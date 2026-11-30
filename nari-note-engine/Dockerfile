FROM python:3.13-slim AS yaneuraou

RUN apt-get update \
    && apt-get install -y --no-install-recommends g++ make git ca-certificates \
    && rm -rf /var/lib/apt/lists/*

# 本番と同じ評価値になるよう、scripts/build-lambda.sh と同じ版・アーキテクチャにそろえる
ARG YANEURAOU_REF=c046f30bef11527c84fd04a1ead5a47abfa910c8
ARG ENGINES="tsuyouraou-mini:SFNN_ka2_4096_8_64_progress8 tsuyouraou-micro:SFNN_ka2_2048_8_64_progress8"
ARG TARGET_CPU=AVX2

RUN git init --quiet /tmp/yaneuraou \
    && git -C /tmp/yaneuraou fetch --quiet --depth 1 https://github.com/yaneurao/YaneuraOu.git "${YANEURAOU_REF}" \
    && git -C /tmp/yaneuraou checkout --quiet FETCH_HEAD

RUN for entry in ${ENGINES}; do \
      name="${entry%%:*}"; arch="${entry#*:}"; \
      make -C /tmp/yaneuraou/source clean >/dev/null; \
      make -C /tmp/yaneuraou/source -j"$(nproc)" normal COMPILER=g++ PYTHON=python3 \
        YANEURAOU_EDITION="YANEURAOU_ENGINE_${arch}" TARGET_CPU="${TARGET_CPU}" >/dev/null || exit 1; \
      mkdir -p "/out/${name}"; \
      cp /tmp/yaneuraou/source/YaneuraOu-by-gcc "/out/${name}/"; \
    done

FROM python:3.13-slim

WORKDIR /app

COPY requirements.txt ./
RUN pip install --no-cache-dir --root-user-action=ignore -r requirements.txt

COPY --from=yaneuraou /out ./engine
COPY src ./src

ENV HOST=0.0.0.0 PORT=8790 PYTHONUNBUFFERED=1
EXPOSE 8790

CMD ["python", "src/server.py"]
