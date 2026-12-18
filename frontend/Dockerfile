FROM node:26-slim
WORKDIR /app

ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN npm install -g corepack@0.37.0 && corepack enable

COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

CMD ["sh", "-c", "pnpm install && pnpm dev --host 0.0.0.0"]
