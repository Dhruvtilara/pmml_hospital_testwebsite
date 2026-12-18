# Node.js Backend Dockerfile
FROM node:20-alpine

WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev

COPY . .

RUN mkdir -p uploads/certs && chmod -R 777 uploads

EXPOSE 8000 8001

HEALTHCHECK --interval=30s --timeout=10s --start-period=15s --retries=3 \
  CMD npm run health || exit 1

CMD ["npm", "start"]
