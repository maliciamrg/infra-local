FROM python:3.11-slim AS build

RUN apt-get update \
    && apt-get install --no-install-recommends -y cmake git libgl1 \
    && rm -rf /var/lib/apt/lists/*

COPY --from=ghcr.io/astral-sh/uv:0.10.4 /uv /bin/

WORKDIR /yolov9
RUN git init \
    && git remote add origin https://github.com/WongKinYiu/yolov9.git \
    && git fetch --depth 1 origin 5b1ea9a8b3f0ffe4fe0e203ec6232d788bb3fcff \
    && git checkout --detach FETCH_HEAD

RUN uv pip install --system -r requirements.txt \
    && uv pip install --system onnx==1.18.0 onnxruntime "onnx-simplifier==0.4.*" onnxscript

ADD https://github.com/WongKinYiu/yolov9/releases/download/v0.1/yolov9-t-converted.pt yolov9-t.pt

RUN sed -i \
      "s/ckpt = torch.load(attempt_download(w), map_location='cpu')/ckpt = torch.load(attempt_download(w), map_location='cpu', weights_only=False)/g" \
      models/experimental.py \
    && python3 export.py --weights ./yolov9-t.pt --imgsz 320 --simplify --include onnx

FROM alpine:3.21
COPY --from=build /yolov9/yolov9-t.onnx /model/yolo.onnx
