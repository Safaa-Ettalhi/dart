FROM node:20-bullseye AS base

# Instal dependencies required by node-canvas / face-api
RUN apt-get update && \
    apt-get install -y --no-install-recommends \
        build-essential \
        python3 \
        python3-pip \
        libcairo2-dev \
        libpango1.0-dev \
        libjpeg-dev \
        libgif-dev \
        librsvg2-dev \
        libgl1 \
        libxi6 \
        libxtst6 \
        libxss1 && \
    rm -rf /var/lib/apt/lists/*

WORKDIR /usr/src/app

RUN mkdir -p uploads

COPY package*.json ./

RUN npm install --omit=dev

COPY . .

ENV NODE_ENV=production \
    PORT=3000

EXPOSE 3000

CMD ["node", "server.js"]

