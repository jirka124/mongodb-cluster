#!/bin/bash
set -e

# Load from .env file if present
[ -f /scripts/.env ] && source /scripts/.env

# Default fallback
ADMIN_USER="${MONGO_INITDB_ROOT_USERNAME:-your_admin}"
ADMIN_PASS="${MONGO_INITDB_ROOT_PASSWORD:-your_pass}"

check_mongo_ready() {
  host=$1
  mongosh --host "$host" --eval "db.adminCommand('ping')" --quiet
  return $?
}

wait_for_mongo() {
  local primary="$1"
  shift
  local secondaries=("$@")

  echo "Waiting for MongoDB primary: $primary"
  until check_mongo_ready "$primary"; do
    echo "Waiting for $primary to be ready..."
    sleep 2
  done

  echo "$primary is ready."

  for host in "${secondaries[@]}"; do
    attempt=0
    max_attempts=30
    until check_mongo_ready "$host" || [ $attempt -ge $max_attempts ]; do
      echo "Waiting for $host... (attempt $attempt/$max_attempts)"
      attempt=$((attempt+1))
      sleep 2
    done
    echo "$host is ready or timed out."
  done
}

wait_for_primary() {
  echo "Waiting for PRIMARY..."
  until mongosh --eval "rs.isMaster().ismaster" --quiet | grep -q "true"; do
    sleep 2
  done
  echo "Primary elected."
}

create_admin_user() {
  echo "Creating admin user..."
  mongosh --eval "
    db = db.getSiblingDB('admin');
    db.createUser({
      user: '${ADMIN_USER}',
      pwd: '${ADMIN_PASS}',
      roles: [{ role: 'root', db: 'admin' }]
    });
    print('Admin user created');
  "
}

# Dynamicky sestav členy pro rs.initiate
generate_member_config() {
  local all_hosts=("$@")
  local id=0
  for host in "${all_hosts[@]}"; do
    if mongosh --host "$host" --eval "db.adminCommand('ping')" --quiet &>/dev/null; then
      local priority=1
      [ $id -gt 0 ] && priority=0.5
      echo "{ _id: $id, host: \"$host\", priority: $priority }"
      ((id++))
    else
      echo "  Skipping $host – not responding." >&2
    fi
  done
}

# Přidává chybějící členy přes rs.add(), pokud tam ještě nejsou
add_missing_members() {
  local all_hosts=("$@")
  local shared_dir="/data/shared/$REPLICA_SET"
  local added_file="$shared_dir/.replica_added_nodes"

  mkdir -p "$shared_dir"
  touch "$added_file"
  echo "Replica set [$REPLICA_SET] - checking for missing members to add..."
  echo "${all_hosts[@]}"

  while true; do
    # Zjisti, zda je tento node PRIMARY
    is_primary=$(mongosh --quiet --eval 'try { db.isMaster().ismaster } catch(e) { false }')
    if [[ "$is_primary" != "true" ]]; then
      echo "[add_missing_members] This node is not PRIMARY. Sleeping..."
      sleep 10
      continue
    fi

    for host in "${all_hosts[@]}"; do
      if grep -q "$host" "$added_file"; then
        continue
      fi

      # Zkontroluj, jestli už je členem podle rs.status
      if mongosh -u "$ADMIN_USER" -p "$ADMIN_PASS" --authenticationDatabase admin --quiet --eval "
        try {
          if (rs.status().members.some(m => m.name === '$host')) {
            print('IN_REPLICA');
          }
        } catch (e) {
          print('CHECK_FAILED');
        }
      " | grep -q "IN_REPLICA"; then
        echo "$host" >> "$added_file"
        echo "$host already present in replica set, skipping."
        continue
      fi

      # Ověř, jestli je node dostupný (ping test)
      if mongosh --host "$host" --eval "try { db.adminCommand('ping') } catch(e) { }" --quiet &>/dev/null; then
        echo "Adding $host to replica set..."
        if mongosh -u "$ADMIN_USER" -p "$ADMIN_PASS" --authenticationDatabase admin --eval "
          try {
            rs.add('$host');
            print('ADD_OK');
          } catch(e) {
            print('ADD_FAIL');
          }
        " | grep -q "ADD_OK"; then
          echo "$host" >> "$added_file"
          echo "Successfully added $host"
        else
          echo "Failed to add $host (already exists or another issue)"
        fi
      else
        echo "$host still unreachable"
      fi
    done

    if [ ! -r "$added_file" ]; then
      echo "Cannot read $added_file"
      exit 1
    fi

    # Zkontroluj, zda jsou všichni přidáni
    local missing=0
    for host in "${all_hosts[@]}"; do
      if ! grep -qF -- "$host" "$added_file"; then
        missing=$((missing + 1))
      fi
    done

    if [ "$missing" -eq 0 ]; then
      echo "All members added"
      break
    fi

    sleep 5
  done
}
