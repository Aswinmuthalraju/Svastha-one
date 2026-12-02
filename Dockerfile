FROM node:24-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY . .
ENV NODE_ENV=production PORT=3000 PATIENT_PORTAL_PORT=3001 DATABASE_PATH=/data/svastha.db FILES_DIR=/data/files
RUN mkdir -p /data && chown -R node:node /data
VOLUME /data
EXPOSE 3000
USER node
CMD ["node", "src/server.js"]
