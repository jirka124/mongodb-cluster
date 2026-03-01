#!/bin/bash
set -e
source /scripts/common.sh

REPLICA_SET="$1"
ROLE="$2"
MEMBERS_CSV="$3"
IFS=',' read -ra ALL_MEMBERS <<< "$MEMBERS_CSV"

# Spusť mongod
mongod --$ROLE --replSet "$REPLICA_SET" --keyFile /data/mongodb-keyfile --port 27017 --bind_ip_all &
MONGO_PID=$!

sleep 5

# Volání přidávání členů
add_missing_members "${ALL_MEMBERS[@]}"

wait $MONGO_PID || {
  echo "mongod exited"
  sleep 10
  exit 1
}
