FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY server.js ./
COPY public ./public
# The latest file, handed to copies that have the password when they check for updates.
COPY index.html ./
COPY dist/version.json ./dist/
ENV PORT=8080
EXPOSE 8080
USER node
CMD ["node", "server.js"]
