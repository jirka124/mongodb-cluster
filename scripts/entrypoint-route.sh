#!/bin/bash
set -e
source /scripts/common.sh

MARKER_FILE="/data/db/.initialized"
CONFIG_REPLICA="rs-config-server"
CONFIG_HOSTS="rawg-config-01:27017,rawg-config-02:27017,rawg-config-03:27017"

echo "Waiting for config server primary..."
until mongosh --host $CONFIG_REPLICA/$CONFIG_HOSTS -u "$ADMIN_USER" -p "$ADMIN_PASS" --authenticationDatabase admin --eval 'rs.isMaster().ismaster' | grep -q true; do
  sleep 5
done

# Wait for all shard replica set primaries
for shard in 1 2 3; do
  replica="rs-shard-0${shard}"
  prefix="rawg-shard-0${shard}"
  echo "Waiting for $replica primary..."
  until mongosh --host $replica/${prefix}-a:27017,${prefix}-b:27017,${prefix}-c:27017 -u "$ADMIN_USER" -p "$ADMIN_PASS" --authenticationDatabase admin --eval 'rs.isMaster().ismaster' | grep -q true; do
    sleep 5
  done
done

echo "Starting mongos..."
mongos --port 27017 --keyFile /data/mongodb-keyfile --configdb $CONFIG_REPLICA/$CONFIG_HOSTS --bind_ip_all &
MONGOS_PID=$!

echo "Waiting for mongos to become responsive..."
until mongosh --port 27017 -u "$ADMIN_USER" -p "$ADMIN_PASS" --authenticationDatabase admin --eval 'db.adminCommand({ ping: 1 })' &>/dev/null; do
  sleep 5
done

if [ ! -f "$MARKER_FILE" ]; then
  echo "First-time setup: adding shards..."

  mongosh --port 27017 -u "$ADMIN_USER" -p "$ADMIN_PASS" --authenticationDatabase admin <<EOF
sh.addShard("rs-shard-01/rawg-shard-01-a:27017")
sh.addShard("rs-shard-01/rawg-shard-01-b:27017")
sh.addShard("rs-shard-01/rawg-shard-01-c:27017")
sh.addShard("rs-shard-02/rawg-shard-02-a:27017")
sh.addShard("rs-shard-02/rawg-shard-02-b:27017")
sh.addShard("rs-shard-02/rawg-shard-02-c:27017")
sh.addShard("rs-shard-03/rawg-shard-03-a:27017")
sh.addShard("rs-shard-03/rawg-shard-03-b:27017")
sh.addShard("rs-shard-03/rawg-shard-03-c:27017")
EOF

  echo "Shards added. Creating marker file."
  touch "$MARKER_FILE"
else
  echo "Marker file exists, skipping shard addition."
fi

wait $MONGOS_PID || {
  echo "mongos process exited unexpectedly."
  sleep 10
  exit 1
}
