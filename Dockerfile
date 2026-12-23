FROM node:22-bookworm-slim
WORKDIR /usr/src/app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY --chown=node:node src ./src
RUN mkdir -p /usr/src/app/uploads && chown node:node /usr/src/app/uploads
USER node
EXPOSE 3000
CMD ["npm","start"]
