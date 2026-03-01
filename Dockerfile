FROM mongo:8.0

COPY ./auth/mongodb-keyfile /data/mongodb-keyfile
RUN chmod 400 /data/mongodb-keyfile
RUN chown 999:999 /data/mongodb-keyfile

RUN apt-get update && \
  apt-get install -y curl gnupg && \
  curl -fsSL https://deb.nodesource.com/setup_20.x | bash - && \
  apt-get install -y nodejs

RUN npm install -g yargs@17.7.2 mongodb@6.5.0 readline-sync@1.4.10

ENV NODE_PATH=/usr/lib/node_modules

WORKDIR /app