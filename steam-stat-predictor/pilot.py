"""Small, resumable Screenshot Oracle baseline. No account secrets required."""
import hashlib
import io
import json
import re
import zipfile
from bisect import bisect_right
from pathlib import Path
from urllib.parse import urlsplit
from urllib.request import Request, HTTPRedirectHandler, build_opener, urlopen
from concurrent.futures import ThreadPoolExecutor

import numpy as np
import pandas as pd
from PIL import Image, ImageOps

REVISION = "6acd6844251afcc943146b3c8d482c9e571062fd"
DATASET = "https://huggingface.co/datasets/FronkonGames/steam-games-dataset"
CSV_URL = f"{DATASET}/resolve/{REVISION}/games.csv"
COLUMNS = ["AppID", "Release date", "Last updated", "Positive", "Negative",
           "Screenshots", "Required age", "Content descriptors"]
BUCKETS = ["0–9", "10–99", "100–999", "1,000+"]
EDGES = [10, 100, 1000]
SIZE = 224
MEAN = np.array([.485, .456, .406], dtype=np.float32)
STD = np.array([.229, .224, .225], dtype=np.float32)
HOSTS = {"shared.akamai.steamstatic.com", "shared.fastly.steamstatic.com",
         "shared.cloudflare.steamstatic.com", "cdn.akamai.steamstatic.com",
         "cdn.cloudflare.steamstatic.com", "cdn.fastly.steamstatic.com",
         "cdn.steamstatic.com", "steamcdn-a.akamaihd.net"}
LIMIT = 8 * 1024 * 1024
SEED = 17

def screenshot_urls(value, appid):
    urls = []
    for raw in str(value).split(","):
        url = raw.strip().strip("'\"[]")
        try:
            p = urlsplit(url)
            if (p.scheme == "https" and p.netloc in HOSTS and not p.fragment
                and f"/apps/{appid}/" in p.path
                and re.search(r"/ss_[a-f0-9]+\.[a-z0-9.]+$", p.path, re.I)
                and url not in urls):
                urls.append(url)
        except ValueError:
            continue
    return urls[:3]

def read_games(csv_path):
    groups = []
    for d in pd.read_csv(csv_path, usecols=COLUMNS, chunksize=10000, low_memory=False):
        release = pd.to_datetime(d["Release date"], format="%b %d, %Y", errors="coerce", utc=True)
        snapshot = pd.to_datetime(d["Last updated"], errors="coerce", utc=True)
        age = (snapshot - release).dt.days
        d["release"], d["age"] = release, age
        positive = pd.to_numeric(d["Positive"], errors="coerce")
        negative = pd.to_numeric(d["Negative"], errors="coerce")
        d["reviews"] = positive + negative
        d["id"] = pd.to_numeric(d["AppID"], errors="coerce")
        eligible = (age.between(365, 730) & positive.ge(0) & negative.ge(0)
                    & d["id"].gt(0) & d["Screenshots"].notna()
                    & pd.to_numeric(d["Required age"], errors="coerce").eq(0)
                    & d["Content descriptors"].fillna("").astype(str).str.strip().isin(["","[]","0"]))
        groups.append(d.loc[eligible, ["id", "release", "age", "reviews", "Screenshots"]].copy())
    if not groups:
        return []
    df = pd.concat(groups, ignore_index=True).drop_duplicates("id").sort_values(["release","id"])
    rows = []
    for r in df.itertuples(index=False):
        urls = screenshot_urls(r.Screenshots, int(r.id))
        if urls:
            rows.append(dict(id=int(r.id), release=r.release.strftime("%Y-%m-%d"),
                             age=int(r.age), y=bisect_right(EDGES, int(r.reviews)), urls=urls))
    return rows

def make_split(rows, n_train, n_test):
    if len(rows) < 10:
        raise ValueError("Too few eligible games; check the dataset/filter before training.")
    cutoff = rows[int(len(rows) * .75)]["release"]
    train = [r for r in rows if r["release"] < cutoff]
    test = [r for r in rows if r["release"] >= cutoff]
    if not train or not test:
        raise ValueError("No strict date split available.")
    rng = np.random.default_rng(SEED)
    def choose(rs, n):
        return [rs[i] for i in rng.choice(len(rs), min(n,len(rs)), replace=False)]
    return choose(train, n_train), choose(test, n_test), cutoff

class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None

def resize_image(blob):
    with Image.open(io.BytesIO(blob)) as im:
        if im.width * im.height > 24_000_000:
            raise ValueError("Image too large")
        return ImageOps.fit(ImageOps.exif_transpose(im).convert("RGB"),
                            (SIZE,SIZE), Image.Resampling.BILINEAR)

def cache_one(row, dest):
    jpg = dest / f'{row["id"]}.png'
    for url in row["urls"]:
        if url not in screenshot_urls(url, row["id"]):
            continue
        if jpg.is_file():
            try:
                with Image.open(jpg) as im:
                    if im.size != (SIZE,SIZE):
                        raise ValueError("Old cache geometry")
                    im.verify()
                return row, jpg, hashlib.sha256(jpg.read_bytes()).hexdigest()
            except (OSError, ValueError):
                pass
        try:
            req = Request(url, headers={"User-Agent":"ScreenshotOracle-Pilot/1"})
            with build_opener(NoRedirect()).open(req, timeout=8) as res:
                blob = res.read(LIMIT + 1)
            if len(blob) > LIMIT:
                continue
            image = resize_image(blob)
            tmp = jpg.with_suffix(".tmp")
            image.save(tmp, format="PNG")
            tmp.replace(jpg)
            return row, jpg, hashlib.sha256(jpg.read_bytes()).hexdigest()
        except (OSError,ValueError,Image.DecompressionBombError):
            continue
    return None

def load_images(rows, dest):
    dest.mkdir(parents=True, exist_ok=True)
    with ThreadPoolExecutor(max_workers=4) as pool:
        output = []
        for i, item in enumerate(pool.map(lambda row: cache_one(row,dest),rows),1):
            if item is not None: output.append(item)
            if i % 100 == 0: print(f"Processed {i}/{len(rows)}; {len(output)} usable",flush=True)
    return output

def clean_splits(train, test):
    seen = set()
    def unique(items):
        kept = []
        for row, path, fingerprint in items:
            if fingerprint not in seen:
                seen.add(fingerprint)
                kept.append((row,path))
        return kept
    return unique(train), unique(test)

def normalize(image):
    a = np.array(image,dtype=np.float32) / 255.0
    return np.ascontiguousarray(((a-MEAN)/STD).transpose(2,0,1))

def tensor_image(path):
    with Image.open(path) as im:
        return normalize(im.convert("RGB"))

def download_csv(path):
    path = Path(path)
    if path.exists(): return path
    import shutil
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".part")
    print("Downloading pinned Steam snapshot metadata (~534 MB once).",flush=True)
    with urlopen(CSV_URL, timeout=60) as response, tmp.open("wb") as out:
        shutil.copyfileobj(response,out,2**20)
    tmp.replace(path)
    return path

def benchmark(y_train, age_train, x_test, y_test, age_test):
    base = np.argmin([np.abs(y_train-k).mean() for k in range(len(BUCKETS))])
    mode = int(np.bincount(y_train,minlength=len(BUCKETS)).argmax())
    lookup = {}
    for b in np.unique(age_train // 60):
        ys = y_train[age_train // 60 == b]
        if len(ys) >= 20:
            lookup[int(b)] = int(np.argmin([np.abs(ys-k).mean() for k in range(len(BUCKETS))]))
    age_pred = np.array([lookup.get(int(b),base) for b in age_test // 60])
    def score(pred):
        return {"accuracy":float((pred==y_test).mean()),
                "mean_absolute_bucket_error":float(np.abs(pred-y_test).mean())}
    pred = x_test.argmax(1)
    delta = np.abs(age_pred-y_test) - np.abs(pred-y_test)
    rng = np.random.default_rng(SEED)
    deltas = rng.choice(delta,(1000,len(delta)),replace=True).mean(1)
    return {"visual":score(pred), "training_mode":score(mode),
            "training_ordinal_median":score(base),"age_only":score(age_pred),
            "visual_mae_improvement_over_age_only_95pct_bootstrap":
                [float(x) for x in np.quantile(deltas,[.025,.975])]}

def run_pilot(cache_dir, out_dir, n_train=800, n_test=240):
    import torch
    from torch import nn
    from torchvision.models import mobilenet_v3_small, MobileNet_V3_Small_Weights
    import onnx
    import onnxruntime as ort

    cache, out = Path(cache_dir), Path(out_dir)
    cache = cache / REVISION
    out.mkdir(parents=True, exist_ok=True)
    rows = read_games(download_csv(cache / "games.csv"))
    tr, te, cutoff = make_split(rows,n_train,n_test)
    assert not ({r["id"] for r in tr} & {r["id"] for r in te})
    print(f"Eligible={len(rows)}, held-out release cutoff={cutoff}, attempts={len(tr)}/{len(te)}")
    a, b = clean_splits(load_images(tr,cache/"images"), load_images(te,cache/"images"))
    if len(a) < 40 or len(b) < 20:
        raise RuntimeError(f"Insufficient usable images: {len(a)}/{len(b)}. Do not fit this sample.")
    y_a = np.array([r["y"] for r,_ in a],dtype=np.int64)
    y_b = np.array([r["y"] for r,_ in b],dtype=np.int64)
    if len(set(y_a)) < 2 or len(set(y_b)) < 2:
        raise RuntimeError("Too little label diversity for a useful run.")
    ages_a = np.array([r["age"] for r,_ in a])
    ages_b = np.array([r["age"] for r,_ in b])
    torch.manual_seed(SEED)
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    print("Running on",device,flush=True)
    backbone = mobilenet_v3_small(weights=MobileNet_V3_Small_Weights.IMAGENET1K_V1)
    width = backbone.classifier[0].in_features
    backbone.classifier = nn.Identity()
    backbone.to(device).eval().requires_grad_(False)
    def embed(items):
        output=[]
        with torch.no_grad():
            for i in range(0,len(items),32):
                stack = np.stack([tensor_image(p) for _,p in items[i:i+32]])
                output.append(backbone(torch.from_numpy(stack).to(device)))
        return torch.cat(output)

    feat_a, feat_b = embed(a), embed(b)
    head = nn.Linear(width,len(BUCKETS)).to(device)
    opt = torch.optim.AdamW(head.parameters(),lr=.002,weight_decay=.01)
    labels=torch.from_numpy(y_a).to(device)
    for epoch in range(30):
        for idx in torch.randperm(len(a),device=device).split(64):
            loss = nn.functional.cross_entropy(head(feat_a[idx]),labels[idx])
            opt.zero_grad(set_to_none=True); loss.backward(); opt.step()
    with torch.no_grad():
        logits = head(feat_b).cpu().numpy()
    results = benchmark(y_a,ages_a,logits,y_b,ages_b)
    manifest = {
        "dataset_url":DATASET, "dataset_revision":REVISION, "target":"snapshot positive + negative reviews",
        "age_filter_days":[365,730], "holdout_release_cutoff":cutoff,
        "eligible_games":len(rows),"train_attempted":len(tr),"test_attempted":len(te),
        "train_games":len(a),"test_games":len(b),"buckets":BUCKETS,
        "train_hits_per_bucket":np.bincount(y_a,minlength=len(BUCKETS)).tolist(),
        "test_hits_per_bucket":np.bincount(y_b,minlength=len(BUCKETS)).tolist(),
        "preprocessing":{"size":[SIZE,SIZE],"layout":"NCHW","crop":"center to square, bilinear resize",
                         "orientation":"EXIF-normalized","mode":"RGB","divisor":255,
                         "mean":MEAN.tolist(),"std":STD.tolist()},
        "device":str(device),"torch":str(torch.__version__),"seed":SEED,"metrics":results,
        "limitations":["Current store screenshots, not verified launch assets.",
                       "Logged public snapshot counts, not sales or a launch forecast.",
                       "No near-duplicate/franchise or provenance audit yet.",
                       "ImageNet pretraining and content filtering can bias the result.",
                       "Held-out predictions are not calibrated probabilities."]}

    manifest["onnx_parity"] = "Not verified; ONNX export and parity check are pending."
    # Preserve the benchmark even if export fails on this machine.
    (out/"report.json").write_text(json.dumps(manifest,indent=2),encoding="utf-8")

    model = nn.Sequential(backbone,head).cpu().eval()
    fixture = np.zeros((SIZE,SIZE,3),dtype=np.uint8)
    fixture[:, :74, 0]=255; fixture[:,74:150,1]=255; fixture[:,150:,2]=255
    fixture=Image.fromarray(fixture)
    fixture.save(out/"known-answer.png")
    test_x=normalize(fixture)[None]
    with torch.no_grad(): reference=model(torch.from_numpy(test_x)).numpy()
    target=out/"pilot.onnx"
    torch.onnx.export(model,(torch.from_numpy(test_x),),str(target),
                      input_names=["image"],output_names=["logits"],opset_version=17,dynamo=False)
    onnx.checker.check_model(str(target))
    ort_logits = ort.InferenceSession(str(target),providers=["CPUExecutionProvider"]).run(
        ["logits"],{"image":test_x})[0]
    np.testing.assert_allclose(ort_logits,reference,rtol=1e-4,atol=1e-4)
    manifest["onnx_sha256"]=hashlib.sha256(target.read_bytes()).hexdigest()
    manifest["onnx_bytes"]=target.stat().st_size
    manifest["known_answer_logits"]=reference[0].tolist()
    manifest["onnx_parity"]="ONNX Runtime CPU matches PyTorch on synthetic fixture; browser not yet verified"
    (out/"report.json").write_text(json.dumps(manifest,indent=2),encoding="utf-8")
    bundle=out/"screenshot-oracle-pilot.zip"
    with zipfile.ZipFile(bundle,"w",compression=zipfile.ZIP_DEFLATED) as z:
        for p in [target,out/"known-answer.png",out/"report.json"]: z.write(p,p.name)
    print(json.dumps(results,indent=2))
    return bundle

def main():
    import argparse
    parser = argparse.ArgumentParser(description="Train and evaluate the Screenshot Oracle pilot.")
    parser.add_argument("--cache", required=True, help="Cache folder outside the repo")
    parser.add_argument("--out", required=True, help="Run output folder outside the repo")
    parser.add_argument("--train", type=int, default=800, help="Maximum training games (default 800)")
    parser.add_argument("--test", type=int, default=240, help="Maximum held-out games (default 240)")
    args = parser.parse_args()
    if args.train < 40 or args.test < 20:
        parser.error("--train must be at least 40 and --test at least 20")
    from multiprocessing import cpu_count
    import torch
    if not torch.cuda.is_available():
        # Avoid saturating every core on the user's desktop on the CPU path.
        torch.set_num_threads(min(4, cpu_count()))
    bundle = run_pilot(args.cache,args.out,n_train=args.train,n_test=args.test)
    print("Bundle ready:",bundle)


if __name__ == "__main__":
    main()
