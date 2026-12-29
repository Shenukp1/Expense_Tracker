# The purpose of this Dockerfile is to install dependencies, run tests,
# build the React frontend, and serve the compiled files with Nginx

# install dependencies and copy source files into a shared base stage
FROM node:20-alpine AS deps
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .

# IMPORTANT_NOTE(shenukp1) Dec 27, 2026:
# Splitting `test` into its own stage lets `runTest.sh` target just the tests
# (`--target test`) without slowing down normal `docker-compose up --build`,
# because Docker automatically skips stages that `runtime` does not use.
FROM deps AS test
RUN npm test

# compile TypeScript and bundle the production React app
FROM deps AS build
RUN npm run build

# serve the compiled static files from `/app/dist` with Nginx
FROM nginx:alpine AS runtime
EXPOSE 80
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
CMD ["nginx", "-g", "daemon off;"]

