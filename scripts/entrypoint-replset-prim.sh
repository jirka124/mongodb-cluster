#!/bin/bash
set -e
source /scripts/common.sh

REPLICA_SET="$1"         # např. rs-shard-01
ROLE="$2"                # "configsvr" nebo "shardsvr"
MEMBERS_CSV="$3"         # např. rawg-shard-01-a:27017,rawg-shard-01-b:27017,...

MARKER_FILE="/data/db/.initialized"
IFS=',' read -ra ALL_MEMBERS <<< "$MEMBERS_CSV"

# Start mongod
mongod --$ROLE --replSet "$REPLICA_SET" --keyFile /data/mongodb-keyfile --port 27017 --bind_ip_all &
MONGO_PID=$!

sleep 5

if [ ! -f "$MARKER_FILE" ]; then
  AVAILABLE_MEMBERS=()
  while IFS= read -r line; do
    AVAILABLE_MEMBERS+=("$line")
  done < <(generate_member_config "${ALL_MEMBERS[@]}")

  if [ ${#AVAILABLE_MEMBERS[@]} -eq 0 ]; then
    echo "No available members"
    kill $MONGO_PID
    exit 1
  fi

  INIT_JS="{
    _id: '$REPLICA_SET',
    version: 1,
    members: [$(IFS=, ; echo "${AVAILABLE_MEMBERS[*]}")]
  }"

  # Přidej configsvr: true pokud je to config server
  if [ "$ROLE" = "configsvr" ]; then
    INIT_JS="{ _id: '$REPLICA_SET', configsvr: true, version: 1, members: [$(IFS=, ; echo "${AVAILABLE_MEMBERS[*]}")] }"
  fi

  mongosh --eval "rs.initiate($INIT_JS);"

  wait_for_primary
  create_admin_user
  touch "$MARKER_FILE"
  echo "Replica set $REPLICA_SET initialized"
fi

add_missing_members "${ALL_MEMBERS[@]}"

wait $MONGO_PID || {
  echo "mongod process exited unexpectedly."
  sleep 10
  exit 1
}
