FROM node:22-alpine

WORKDIR /usr/src/app

COPY package*.json ./
RUN npm install --omit=dev

# Copy application files directly into working directory
COPY . .

ENV NODE_ENV=development
EXPOSE 3000

USER node
CMD ["node", "server.js"]
