FROM node:22-slim
WORKDIR /app
COPY . .
ENV DATA_DIR=/data TRUST_PROXY=1
EXPOSE 8787
CMD ["node", "--no-warnings", "server/index.mjs"]
