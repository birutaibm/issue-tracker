FROM node:24-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci --ignore-scripts
COPY . .
RUN npm run build

ENV NODE_ENV=production
ENV DATABASE_PATH=/home/node/issue-tracker/.data/database.sqlite
RUN mkdir -p /home/node/issue-tracker/.data && chown node:node /home/node/issue-tracker/.data
USER node
EXPOSE 3000

# migrations no start (com o volume já montado), depois a aplicação
CMD ["sh", "-c", "NODE_OPTIONS='--import tsx' npx knex migrate:latest --knexfile knexfile.ts && exec node dist/index.js"]
