const { execSync, spawn } = require("child_process");
const fs = require("fs");
const path = require("path");

const ADMIN_USER = process.env.MONGO_INITDB_ROOT_USERNAME || "your_admin";
const ADMIN_PASS = process.env.MONGO_INITDB_ROOT_PASSWORD || "your_pass";
const RAWG_USER = process.env.MONGO_RAWG_USER || "your_user";
const RAWG_PASS = process.env.MONGO_RAWG_PASS || "your_pass";

const MONGO_HOST = "rawg-router-01";
const MONGO_PORT = 27017;

const MONGO_URI_ADMIN = `mongodb://${ADMIN_USER}:${ADMIN_PASS}@${MONGO_HOST}:${MONGO_PORT}/admin`;
const MONGO_URI_RAWG = `mongodb://${RAWG_USER}:${RAWG_PASS}@${MONGO_HOST}:${MONGO_PORT}/rawg`;

async function waitForMongo(userDesc, uri) {
  while (true) {
    try {
      execSync(`mongosh "${uri}" --eval "db.adminCommand('ping')"`, {
        stdio: "ignore",
      });
      console.log(`${userDesc} connected.`);
      break;
    } catch (e) {
      console.log(`Waiting for ${userDesc}...`);
      await new Promise((r) => setTimeout(r, 1000));
    }
  }
}

function isAlreadyInitialized() {
  try {
    const result = execSync(`mongosh "${MONGO_URI_ADMIN}" --quiet --eval "
      db = db.getSiblingDB('rawg');
      db.init.findOne({ initialized: true }) ? 'yes' : 'no';
    "`)
      .toString()
      .trim();
    return result === "yes";
  } catch {
    return false;
  }
}

function waitForShards() {
  const maxWait = 120;
  let waited = 0;
  const interval = 5;

  while (true) {
    try {
      const result = execSync(`mongosh "${MONGO_URI_ADMIN}" --quiet --eval "
        const shards = sh.status().value?.shards || [];
        const draining = shards.filter(s => s.state === 'draining');
        print(JSON.stringify({ count: shards.length, draining: draining.length }));
      "`)
        .toString()
        .trim();

      const { count, draining } = JSON.parse(result);

      if (count > 0 && draining === 0) {
        console.log(`Shards ready: ${count}`);
        break;
      } else {
        console.log(
          `Shards not ready (count: ${count}, draining: ${draining}), waiting...`
        );
      }
    } catch {
      console.log("Unable to check shards status, retrying...");
    }

    waited += interval;
    if (waited >= maxWait) {
      throw new Error("Timeout waiting for shards to be ready.");
    }
    execSync(`sleep ${interval}`);
  }
}

function createImportUser() {
  try {
    execSync(`mongosh "${MONGO_URI_ADMIN}" --eval '
      db = db.getSiblingDB("rawg");
      db.createUser({
        user: "${RAWG_USER}",
        pwd: "${RAWG_PASS}",
        roles: [{ role: "readWrite", db: "rawg" }]
      });
    '`);
    console.log("Import user created.");
  } catch (e) {
    console.warn("Could not create import user (maybe already exists).");
  }
}

function createValidatedCollections() {
  const schemaDir = "/schemas";
  const schemaFiles = fs
    .readdirSync(schemaDir)
    .filter((f) => f.endsWith(".js"));

  for (const file of schemaFiles) {
    const collectionName = path.basename(file, ".js");
    const schemaPath = path.join(schemaDir, file);
    const schema = require(schemaPath);

    try {
      console.log(`Creating collection '${collectionName}' with schema...`);
      execSync(`mongosh "${MONGO_URI_RAWG}" --quiet --eval '
        db = db.getSiblingDB("rawg");
        db.getCollection("${collectionName}").drop();
        db.createCollection("${collectionName}", ${JSON.stringify(schema)});
      '`).toString();
      console.log(`Collection '${collectionName}' created.`);
    } catch (e) {
      console.warn(
        `Could not create '${collectionName}' (maybe exists):`,
        e.message
      );
    }
  }
}

function enableShardingAndShardCollections() {
  const collectionsToShard = [
    {
      name: "games",
      key: { id: 1 },
      chunkSize: 2, // FIXME: DEMO ONLY!! Neefektivní: https://www.mongodb.com/docs/v7.0/reference/command/configureCollectionBalancing/#mongodb-dbcommand-dbcmd.configureCollectionBalancing
    },
  ];

  try {
    // Zapnutí shardingu pro databázi
    execSync(`mongosh "${MONGO_URI_ADMIN}" --quiet --eval '
      sh.enableSharding("rawg");
    '`);

    console.log("Sharding enabled for DB 'rawg'.");

    for (const {
      name,
      key,
      chunkSize,
      defragmentCollection,
      enableAutoMerger,
    } of collectionsToShard) {
      const keyStr = JSON.stringify(key);

      // Provede shardování kolekce
      execSync(`mongosh "${MONGO_URI_ADMIN}" --quiet --eval '
        sh.shardCollection("rawg.${name}", ${keyStr});
      '`);
      console.log(`Collection '${name}' sharded on key ${keyStr}`);

      // volitelné nastavení chunku pro kolekci
      if (
        chunkSize ||
        defragmentCollection !== undefined ||
        enableAutoMerger !== undefined
      ) {
        const balanceConfig = {
          configureCollectionBalancing: `rawg.${name}`,
        };

        if (chunkSize) balanceConfig.chunkSize = chunkSize;
        if (defragmentCollection !== undefined)
          balanceConfig.defragmentCollection = defragmentCollection;
        if (enableAutoMerger !== undefined)
          balanceConfig.enableAutoMerger = enableAutoMerger;

        const balanceStr = JSON.stringify(balanceConfig);
        execSync(`mongosh "${MONGO_URI_ADMIN}" --quiet --eval '
          db.adminCommand(${balanceStr});
        '`);
        console.log(`Chunk balancing configured for '${name}': ${balanceStr}`);
      }
    }
  } catch (e) {
    console.warn("Sharding failed:", e.message);
  }
}

async function importDatasets() {
  const files = fs.readdirSync("/datasets").filter((f) => f.endsWith(".json"));

  for (const file of files) {
    const collection = path.basename(file, ".json");
    const filePath = `/datasets/${file}`;

    console.log(`⬇ Importing ${collection}...`);

    await new Promise((resolve) => {
      const proc = spawn("mongoimport", [
        "--host",
        MONGO_HOST,
        "--port",
        `${MONGO_PORT}`,
        "-u",
        RAWG_USER,
        "-p",
        RAWG_PASS,
        "--authenticationDatabase",
        "rawg",
        "--db",
        "rawg",
        "--collection",
        collection,
        "--file",
        filePath,
        "--type",
        "json",
        "--jsonArray",
      ]);

      const summaryRegex =
        /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}\+\d{4}\s+\d+ document\(s\) imported successfully/;

      proc.stdout.on("data", (data) => {
        const lines = data.toString().split("\n");
        for (const line of lines) {
          if (summaryRegex.test(line)) {
            console.log(line.trim());
          }
        }
      });

      proc.stderr.on("data", (data) => {
        const lines = data.toString().split("\n");
        for (const line of lines) {
          if (summaryRegex.test(line)) {
            console.log(line.trim());
          }
        }
      });

      proc.on("close", () => resolve());
    });
  }

  console.log("All datasets processed.");
}

(async () => {
  await waitForMongo("admin user", MONGO_URI_ADMIN);

  if (isAlreadyInitialized()) {
    console.log("Already initialized, IM READY!");
    return;
  }

  waitForShards();
  createImportUser();

  await waitForMongo("import user", MONGO_URI_RAWG);
  createValidatedCollections();
  enableShardingAndShardCollections();
  importDatasets();

  // Insert init marker inside db
  execSync(`mongosh "${MONGO_URI_RAWG}" --eval '
    db = db.getSiblingDB("rawg");
    db.init.insertOne({ initialized: true, timestamp: new Date() });
  '`);

  console.log("IM READY!");
})();
