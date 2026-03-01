const { spawnSync } = require("child_process");
const yargs = require("yargs");

const argv = yargs
  .option("query", {
    alias: "q",
    type: "number",
    description: "Číslo dotazu, který se má spustit",
    demandOption: true,
  })
  .option("host", {
    alias: "h",
    type: "string",
    description: "MongoDB host (např. rawg-router-01)",
  })
  .option("port", {
    alias: "p",
    type: "number",
    description: "MongoDB port (např. 27017)",
  })
  .help().argv;

const ADMIN_USER = process.env.MONGO_INITDB_ROOT_USERNAME || "admin";
const ADMIN_PASS = process.env.MONGO_INITDB_ROOT_PASSWORD || "pass";

function executeQuery(query, id, host, port) {
  const finalHost = argv.host || host || "localhost";
  const finalPort = argv.port || port || 27017;
  const uri = `mongodb://${ADMIN_USER}:${ADMIN_PASS}@${finalHost}:${finalPort}/rawg?authSource=admin`;

  console.log(`\n Spouštím dotaz č. ${id} na ${finalHost}:${finalPort}...\n`);

  const result = spawnSync("mongosh", [uri, "--quiet", "--eval", query], {
    encoding: "utf-8",
  });

  if (result.stdout) console.log(result.stdout);
  if (result.stderr) console.error(result.stderr);
  if (result.error)
    console.error("Chyba při spuštění mongosh:", result.error.message);
}

/* KATEGORIE 1 - Agregace */
/* PŘÍKLAD 1: Zobrazit výpis herních platform seřazených podle počtu her které jsou pro ní kompatibilní */
/* POPIS: v rámci definice dotazu */
/* VÝSTUP
  [
    { _id: 4, game_count: 5599, platform_name: 'PC' },
    { _id: 5, game_count: 2228, platform_name: 'macOS' },
    { _id: 18, game_count: 1977, platform_name: 'PlayStation 4' },
    { _id: 1, game_count: 1851, platform_name: 'Xbox One' },
    { _id: 6, game_count: 1436, platform_name: 'Linux' }
  ]
*/
function runQuery1() {
  const query = `
  db = db.getSiblingDB("rawg");
  const res = db.games_platforms.aggregate([

    /* vytvoří z dokumentů skupinky podle property "platform_id" a pro každou skupinu agreguje celkový počet */
    { $group: { _id: "$platform_id", game_count: { $sum: 1 } } },
    
    /*
     ke každé vlastní property "_id" res. "platform_id" vloží podle property "id" v
     kolekci "platforms" objekt s daným "id" a uloží ho jako property platform_info
    */
    {
      $lookup: {
        from: "platforms",
        localField: "_id",
        foreignField: "id",
        as: "platform_info"
      }
    },

    /* rozbalí případné pole "platform_info" a pro každý element pole vytvoří nový objekt s ostatními properties objektu  */
    { $unwind: "$platform_info" },

    /* ze současné podoby objektu vybere pouze definované parametry */
    {
      $project: {
        platform_name: "$platform_info.name",
        game_count: 1
      }
    },

    /* seřadí výsledky od max po min */
    { $sort: { game_count: -1 } },

    /* omezí výsledky pouze na 5 */
    { $limit: 5 }
  ])
  print(res)
  `;
  const defaultHost = "rawg-router-01";
  const defaultPort = 27017;
  executeQuery(query, 1, defaultHost, defaultPort);
}

/* KATEGORIE 1 - Agregace */
/* PŘÍKLAD 2: Zobrazit výpis herních vydavatelů, kteří vydali více než jednu hru od těch co jich vydali nejméně  */
/* POPIS: v rámci definice dotazu */
/* VÝSTUP
  [
    { _id: 3562, published_count: 2, publisher_name: 'The Sidekicks' },
    { _id: 3627, published_count: 2, publisher_name: 'Re-Logic' },
    { _id: 9225, published_count: 2, publisher_name: 'Giants Software' },
    ...
  ]
*/
function runQuery2() {
  const query = `
  db = db.getSiblingDB("rawg");
  const res = db.games_publishers.aggregate([

    /* vytvoří z dokumentů skupinky podle property "publisher_id" a pro každou skupinu agreguje celkový počet */
    { $group: { _id: "$publisher_id", published_count: { $sum: 1 } } },

    /* vyfiltruje pouze na dokumenty kde je počet her větší než 1 */
    { $match: { published_count: { $gt: 1 } } },

    /*
     ke každé vlastní property "_id" res. "published_id" vloží podle property "id" v
     kolekci "publishers" objekt s daným "id" a uloží ho jako property publisher_info
    */
    {
      $lookup: {
        from: "publishers",
        localField: "_id",
        foreignField: "id",
        as: "publisher_info"
      }
    },

    /* rozbalí případné pole "publisher_info" a pro každý element pole vytvoří nový objekt s ostatními properties objektu  */
    { $unwind: "$publisher_info" },

    /* ze současné podoby objektu vybere pouze definované parametry */
    {
      $project: {
        publisher_name: "$publisher_info.name",
        published_count: 1
      }
    },

    /* seřadí výsledky od min po max */
    { $sort: { published_count: 1 } },

    /* omezí výsledky pouze na 20 */
    { $limit: 20 }
  ])
  print(res)`;
  const defaultHost = "rawg-router-01";
  const defaultPort = 27017;
  executeQuery(query, 2, defaultHost, defaultPort);
}

/* KATEGORIE 1 - Agregace */
/* PŘÍKLAD 3: Zobrazit výpis herních platform seřazených podle počtu her které jsou pro ní kompatibilní a nejsou starší než z roku 2010 */
/* POPIS: v rámci definice dotazu */
/* VÝSTUP
  [
    { _id: 4, platform: 4, game_count: 4618 },
    { _id: 5, platform: 5, game_count: 1908 },
    { _id: 18, platform: 18, game_count: 1792 },
    { _id: 1, platform: 1, game_count: 1732 },
    { _id: 6, platform: 6, game_count: 1273 }
  ]
*/
// "released_at": "2019-05-03",
function runQuery3() {
  const query = `
  db = db.getSiblingDB("rawg");
  const res = db.games_platforms.aggregate([
    /* vyfiltrujeme záznamy, kde "released_at" je null */
    { $match: { released_at: { $ne: null } } },

    /* vytvoříme novou property release_year popisující rok vydání */
    {
      $addFields: {
        release_year: {
          $toInt: { $substr: ["$released_at", 0, 4] }
        }
      }
    },

    /* vyfiltrujeme všechny hry, které jsou starší než 2010 */
    { $match: { release_year: { $gte: 2010 } } },

    /* vytvoří z dokumentů skupinky podle property "platform_id" a pro každou skupinu agreguje seznam referenčních klíčů odkazujích na kolekci her */
    {
      $group: {
        _id: "$platform_id",
        unique_games: { $addToSet: "$game_id" }
      }
    },

    /* vybereme že chceme nechat pouze konkrétní pole platform a game_count */
    {
      $project: {
        platform: "$_id",
        game_count: { $size: "$unique_games" }
      }
    },

    /* seřadíme od největšího */
    { $sort: { game_count: -1 } },
     
    /* limitujeme na 5 záznamů */
    { $limit: 5 }
  ]);
  print(res)`;
  const defaultHost = "rawg-router-01";
  const defaultPort = 27017;
  executeQuery(query, 3, defaultHost, defaultPort);
}

/* KATEGORIE 1 - Agregace */
/* PŘÍKLAD 4: Zobrazit průměrné hodnocení her po dekádách vydání */
/* POPIS: v rámci definice dotazu */
/* VÝSTUP:
  [
    { _id: '0s', avg_rating: 2.6063636363636364, count: 55 },
    { _id: '1970s', avg_rating: 2.09, count: 1 },
    { _id: '1980s', avg_rating: 3.567037037037037, count: 27 },
    { _id: '1990s', avg_rating: 3.6716239316239316, count: 234 },
    { _id: '2000s', avg_rating: 3.5928246013667424, count: 878 },
    { _id: '2010s', avg_rating: 3.1209689349112426, count: 4056 },
    { _id: '2020s', avg_rating: 3.532029372496662, count: 749 }
  ]
*/
function runQuery4() {
  const query = `
  db = db.getSiblingDB("rawg");
  const res = db.games.aggregate([

    /* Vytvoří novou property "decade" – např. "2010s" */
    {
      $addFields: {
        decade: {
          $concat: [
            { $substr: ["$released", 0, 3] },
            "0s"
          ]
        }
      }
    },

    /* Seskupí podle dekády a agreguje průměrné hodnocení a počet her */
    {
      $group: {
        _id: "$decade",
        avg_rating: { $avg: "$rating" },
        count: { $sum: 1 }
      }
    },

    /* Seřadí podle dekády */
    { $sort: { _id: 1 } }
  ]);
  print(res)`;
  const defaultHost = "rawg-router-01";
  const defaultPort = 27017;
  executeQuery(query, 4, defaultHost, defaultPort);
}

/* KATEGORIE 1 - Agregace */
/* PŘÍKLAD 5: Zobrazit výpis her s jejich platformami (herní kombinace) */
/* POPIS: v rámci definice dotazu */
/* VÝSTUP:
  [
    {
      _id: ObjectId('682d70b48ab7518ccb5f7bbd'),
      game_name: 'The Witcher 3: Wild Hunt',
      platform_name: 'Xbox Series S/X'
    },
    {
      _id: ObjectId('682d70b48ab7518ccb5f7bbe'),
      game_name: 'The Witcher 3: Wild Hunt',
      platform_name: 'Nintendo Switch'
    },
    ...
  ]
*/
function runQuery5() {
  const query = `
  db = db.getSiblingDB("rawg");
  const res = db.games_platforms.aggregate([

    /* spojení s kolekcí her podle game_id */
    {
      $lookup: {
        from: "games",
        localField: "game_id",
        foreignField: "id",
        as: "game_info"
      }
    },

    /* rozbalení výsledného pole "game_info" */
    { $unwind: "$game_info" },

    /* spojení s kolekcí platforem podle platform_id */
    {
      $lookup: {
        from: "platforms",
        localField: "platform_id",
        foreignField: "id",
        as: "platform_info"
      }
    },

    /* rozbalení výsledného pole "platform_info" */
    { $unwind: "$platform_info" },

    /* výběr názvu hry a názvu platformy */
    {
      $project: {
        game_name: "$game_info.name",
        platform_name: "$platform_info.name"
      }
    },

    /* omezíme počet výsledků na 200 */
    { $limit: 200 }
  ]);
  print(res)`;
  const defaultHost = "rawg-router-01";
  const defaultPort = 27017;
  executeQuery(query, 5, defaultHost, defaultPort);
}

/* KATEGORIE 1 - Agregace */
/* PŘÍKLAD 6: Zobrazit souhrnnou statistiku podle zaokrouhleného hodnocení */
/* POPIS: v rámci definice dotazu */
/* VÝSTUP:
  [
    { _id: 5, total_ratings: 38977, games_count: 31 },
    { _id: 4, total_ratings: 1079794, games_count: 2636 },
    { _id: 3, total_ratings: 281901, games_count: 2265 },
    ...
  ]
*/
function runQuery6() {
  const query = `
  db = db.getSiblingDB("rawg");
  const res = db.games.aggregate([

    /* zaokrouhlíme hodnocení her na celé číslo */
    {
      $project: {
        rounded_rating: { $round: ["$rating", 0] },
        ratings_count: 1
      }
    },

    /* seskupíme podle zaokrouhleného hodnocení */
    {
      $group: {
        _id: "$rounded_rating",
        total_ratings: { $sum: "$ratings_count" },
        games_count: { $sum: 1 }
      }
    },

    /* seřadíme od nejvyššího hodnocení dolů */
    { $sort: { _id: -1 } }
  ]);
  print(res)`;
  const defaultHost = "rawg-router-01";
  const defaultPort = 27017;
  executeQuery(query, 6, defaultHost, defaultPort);
}

/* KATEGORIE 2 - Práce s daty mimo read "C_UD" */
/* PŘÍKLAD 7: Vložit nový dokument do kolekce publishers, pokud neexistuje záznam s id -1 */
/* POPIS: v rámci definice dotazu */
/* VÝSTUP:
  Vložen záznam s ID: ObjectId('682d85c0189a25e448d861e0')
*/
function runQuery7() {
  const query = `
  db = db.getSiblingDB("rawg");

  /* zjištění, zda už záznam s id -1 existuje */
  const exists = db.publishers.findOne({ id: -1 });

  /* pokud neexistuje, vloží nový záznam */
  if (!exists) {
    const res = db.publishers.insertOne({
      id: -1,
      name: "Test Studios",
      slug: "test-studios",
      games_count: 0,
      image_background: null
    });
    print("Vložen záznam s ID:", res.insertedId);
  } else {
    print("Vydavatel již existuje, nelze provést.");
  }`;
  const defaultHost = "rawg-router-01";
  const defaultPort = 27017;
  executeQuery(query, 7, defaultHost, defaultPort);
}

/* KATEGORIE 2 - Práce s daty mimo read "C_UD" */
/* PŘÍKLAD 8: Upravit existující záznam o publisherovi s id -1 tak, že k jménu i slug připojí příponu */
/* POPIS: v rámci definice dotazu */
/* VÝSTUP:
  Upraveno záznamů: 1
*/
function runQuery8() {
  const query = `
  db = db.getSiblingDB("rawg");

  /* načtení existujícího záznamu podle id */
  const publisher = db.publishers.findOne({ id: -1 });

  if (publisher) {
    /* vytvoření nových hodnot jména a slugu */
    const updatedName = publisher.name + " Try";
    const updatedSlug = publisher.slug + "-try";

    /* provedení aktualizace pomocí $set */
    const res = db.publishers.updateOne(
      { id: -1 },
      {
        $set: {
          name: updatedName,
          slug: updatedSlug
        }
      }
    );
    print("Upraveno záznamů:", res.modifiedCount);
  } else {
    print("Vydavetel s id -1 nebyl nalezen, nelze provést.");
  }`;
  const defaultHost = "rawg-router-01";
  const defaultPort = 27017;
  executeQuery(query, 8, defaultHost, defaultPort);
}

/* KATEGORIE 2 - Práce s daty mimo read "C_UD" */
/* PŘÍKLAD 9: Náhodně vymazat 1–4 záznamy publisherů, jejichž slug končí na "ga" */
/* POPIS: v rámci definice dotazu */
/* VÝSTUP:
  Vydavatel smazán: Ben Lega
  Vydavatel smazán: Fabian Sluga
  Celkem smazáno: 2
*/
function runQuery9() {
  const query = `
  db = db.getSiblingDB("rawg");

  /* najde publishery, jejichž slug končí na "ga" (case insensitive) */
  const candidates = db.publishers.find({ slug: /ga$/i }).toArray();

  if (candidates.length === 0) {
    print("Nebyl nalezen žádný vydavatel končící na 'ga'");
  } else {
    /* zamíchá pole náhodně */
    candidates.sort(() => Math.random() - 0.5);

    /* vybere náhodný počet mezi 1 a 4 (ne více než existuje) */
    const deleteCount = Math.min(candidates.length, Math.floor(Math.random() * 4) + 1);
    const selected = candidates.slice(0, deleteCount);

    let deleted = 0;

    /* smaže vybrané publishery */
    for (const pub of selected) {
      const res = db.publishers.deleteOne({ _id: pub._id });
      if (res.deletedCount > 0) {
        deleted += 1;
        print("Vydavatel smazán:", pub.name);
      }
    }

    print("Celkem smazáno:", deleted);
  }`;
  const defaultHost = "rawg-router-01";
  const defaultPort = 27017;
  executeQuery(query, 9, defaultHost, defaultPort);
}

/* KATEGORIE 2 - Práce s daty mimo read "C_UD" */
/* PŘÍKLAD 10: Náhodně nahradit vydavetele s id -2 jednou ze dvou variant (A nebo B) */
/* POPIS: v rámci definice dotazu */
/* VÝSTUP:
  Náhodně vybrán vydavetel:
{
  id: -2,
  name: 'SuperSoft Studios',
  slug: 'supersoft-studios',
  games_count: 13,
  image_background: null
}
Nahrazen nebo Vložen: vložen
*/
function runQuery10() {
  const query = `
  db = db.getSiblingDB("rawg");

  /* náhodně zvolí jednu z dvou variant (A nebo B) */
  const random = Math.random();
  const selected = random < 0.5
    ? {
        id: -2,
        name: "SuperSoft Studios",
        slug: "supersoft-studios",
        games_count: 13,
        image_background: null
      }
    : {
        id: -2,
        name: "PixelForge Interactive",
        slug: "pixelforge-interactive",
        games_count: 1,
        image_background: null
      };

  /* provede nahrazení dokumentu podle id, nebo vloží nový pokud neexistuje */
  const res = db.publishers.replaceOne(
    { id: -2 },
    selected,
    { upsert: true }
  );

  print("Náhodně vybrán vydavetel:");
  print(selected);
  print("Nahrazen nebo Vložen:", res.upsertedId || res.modifiedCount ? "nahrazen": "vložen");`;
  const defaultHost = "rawg-router-01";
  const defaultPort = 27017;
  executeQuery(query, 10, defaultHost, defaultPort);
}

/* KATEGORIE 2 - Práce s daty mimo read "C_UD" */
/* PŘÍKLAD 11: Vložit nový záznam a upravit/smazat jiné v rámci jednoho bulkWrite příkazu */
/* POPIS: v rámci definice dotazu */
/* VÝSTUP:
  {
    acknowledged: true,
    insertedCount: 1,
    insertedIds: { '0': ObjectId('682d867915445b0499d861e0') },
    matchedCount: 1,
    modifiedCount: 1,
    deletedCount: 1,
    upsertedCount: 0,
    upsertedIds: {}
  }
*/
function runQuery11() {
  const query = `
  db = db.getSiblingDB("rawg");

  /* najde publishery obsahující "ele" v názvu a vybere až 2 náhodné ze předu / zadu */
  const candidates = db.publishers.find({ name: /ele/i }).limit(2).sort({name: Math.random() < 0.5 ? 1: -1}).toArray();

  const ops = [];

  /* vloží nový testovací dokument */
  ops.push({
    insertOne: {
      document: {
        id: NumberInt(-3),
        name: "BulkWritePro",
        slug: "bulkwritepro",
        games_count: NumberInt(11),
        image_background: null
      }
    }
  });

  /* pokud existuje první kandidát, aktualizuje jeho jméno */
  if (candidates.length > 0) {
    ops.push({
      updateOne: {
        filter: { _id: candidates[0]._id },
        update: { $set: { name: candidates[0].name + " UPDATE" } }
      }
    });

    /* pokud existuje i druhý, smaže ho */
    if (candidates[1]) {
      ops.push({
        deleteOne: {
          filter: { _id: candidates[1]._id }
        }
      });
    }
  }

  /* provede všechny operace najednou */
  const res = db.publishers.bulkWrite(ops);
  print(res);`;
  const defaultHost = "rawg-router-01";
  const defaultPort = 27017;
  executeQuery(query, 11, defaultHost, defaultPort);
}

/* KATEGORIE 2 - Práce s daty mimo read "C_UD" */
/* PŘÍKLAD 12: Označit vydavatele, kteří mají méně her než je průměrné množství, prefixem a sufixem */
/* POPIS: v rámci definice dotazu */
/* VÝSTUP
  Průměr: 3.039791102699854
  Upraveno vydavatelů: 72806
*/
function runQuery12() {
  const query = `
  db = db.getSiblingDB("rawg");

  // Získání průměrného počtu her z publishers.games_count
  const avgCount = db.publishers.aggregate([
    /* seskupíme do jedné skupiny (null) a vypočteme průměr */
    { $group: { _id: null, avg: { $avg: "$games_count" } } }
  ]).toArray()[0].avg;

  print("Průměr:", avgCount);

  // Update publisherů, kteří mají méně než průměr
  const res = db.publishers.updateMany(

    /* najde pouze ty co mají méně než průměr her */
    { games_count: { $lt: avgCount } },
    [

      /* nastaví jim nové jméno a slug s prefixy a sufixy */
      {
        $set: {
          name: { $concat: ["LOSER-", "$name", " :)"] },
          slug: {
            $toLower: {
              $concat: ["loser-", "$slug", "-loser"]
            }
          }
        }
      }
    ]
  );

  print("Upraveno vydavatelů:", res.modifiedCount);`;
  const defaultHost = "rawg-router-01";
  const defaultPort = 27017;
  executeQuery(query, 12, defaultHost, defaultPort);
}

/* KATEGORIE 3 - Nested (embedded) dokumenty (i bez lookup) */
/* PŘÍKLAD 13: Zobrazit všechny hry co mají alespoň 3 různé stupně hodnocení a seřadit je od těch co mají nejvíce */
/* POPIS: v rámci definice dotazu */
/* VÝSTUP
  [
    {
      _id: ObjectId('682d70ad0ac61041c878bdf9'),
      name: 'Red Dead Redemption 2',
      ratings_count: 4
    },
    {
      _id: ObjectId('682d70ad0ac61041c878bdfa'),
      name: 'BioShock Infinite',
      ratings_count: 4
    },
    ...
  ]
*/
function runQuery13() {
  const query = `
  db = db.getSiblingDB("rawg");

  const res = db.games.aggregate([

    /* vybere pouze vybrané vlastnosti a vytvoří novou vlastnost */
    {
      $project: {
        name: 1,
        ratings_count: { $size: "$ratings" }
      }
    },

    /* vyfiltruje všechny hry co nemají více než 3 různé druhy hodnocení */
    { $match: { ratings_count: { $gte: 3 } } },

    /* seřadí výsledky od největšího počtu různých typů hodnocení */
    { $sort: { ratings_count: -1 } },

    /* limituje počet výsledků na max 10 */
    { $limit: 10 }
  ]);

  print(res);`;
  const defaultHost = "rawg-router-01";
  const defaultPort = 27017;
  executeQuery(query, 13, defaultHost, defaultPort);
}

/* KATEGORIE 3 - Nested (embedded) dokumenty (i bez lookup) */
/* PŘÍKLAD 14: Najít pro každý počet stupeň hodnocení celkový počet a procento zastoupení z celku */
/* POPIS: v rámci definice dotazu */
/* VÝSTUP
  [
    { _id: 'recommended', total: 623842, avg_percent: 38.37231021394065 },
    {
      _id: 'exceptional',
      total: 435002,
      avg_percent: 18.837715392061956
    },
    { _id: 'meh', total: 266844, avg_percent: 25.67618385800402 },
    { _id: 'skip', total: 135586, avg_percent: 21.252834645669292 }
  ]
*/
function runQuery14() {
  const query = `
  db = db.getSiblingDB("rawg");

  const res = db.games.aggregate([

    /* rozloží pole ratings na všechny kombinace */
    { $unwind: "$ratings" },

    /* vytvoří skupinky podle ratings.title a vypočte pro každou celkem hlasů a průměr procent */
    {
      $group: {
        _id: "$ratings.title",
        total: { $sum: "$ratings.count" },
        avg_percent: { $avg: "$ratings.percent" }
      }
    },

    /* seřadí výsledky od největšího počtu hlasů */
    { $sort: { total: -1 } },

    /* limituje výstup na max 5 výsledků */
    { $limit: 5 }
  ]);

  print(res);`;
  const defaultHost = "rawg-router-01";
  const defaultPort = 27017;
  executeQuery(query, 14, defaultHost, defaultPort);
}

/* KATEGORIE 3 - Nested (embedded) dokumenty (i bez lookup) */
/* PŘÍKLAD 15: Zobrazit seznam her které jsou vhodné pro kategorie teen nebo everyone a současně mají dostatek hodnocení a doporučení a současně mají alespoň jedno alternativní jméno */
/* POPIS: v rámci definice dotazu */
/* VÝSTUP
  [
    {
      _id: ObjectId('682d70ad0ac61041c878bdff'),
      name: 'Destiny 2',
      ratings_count: 2640,
      suggestions_count: 1238,
      alternative_names: [ 'Destiny 2: New Light', 'Destiny: Guardians' ],
      esrb_rating: 'teen'
    },
    {
      _id: ObjectId('682d70ad0ac61041c878be10'),
      name: 'Apex Legends',
      ratings_count: 2383,
      suggestions_count: 675,
      alternative_names: [ 'Apex 레전드™', '《Apex 英雄》', 'エーペックスレジェンズ' ],
      esrb_rating: 'teen'
    },
    ...
  ]
*/
function runQuery15() {
  const query = `
  db = db.getSiblingDB("rawg");

  const res = db.games.find(

  /* najdeme pouze hry splňující následující podmínky */
  {
    esrb_rating: { $in: ["teen", "everyone"] },
    suggestions_count: { $gt: 500 },
    ratings_count: { $gt: 10 },
    alternative_names: { $exists: true, $not: { $size: 0 } }
  },
  
  /* projekcí vybereme pouze dané pole */
  {
    name: 1,
    esrb_rating: 1,
    suggestions_count: 1,
    ratings_count: 1,
    alternative_names: 1
  }).limit(10); // limitujeme na max 10 záznamů

  print(res.toArray());`;
  const defaultHost = "rawg-router-01";
  const defaultPort = 27017;
  executeQuery(query, 15, defaultHost, defaultPort);
}

/* KATEGORIE 3 - Nested (embedded) dokumenty (i bez lookup) */
/* PŘÍKLAD 16: Zobrazit seznam her co mají největší množství hlasování (hodnocení) o kvalitě */
/* POPIS: v rámci definice dotazu */
/* VÝSTUP
  [
    {
      total_votes: 7205,
      game_name: 'Grand Theft Auto V',
      avg_percent: 25
    },
    {
      total_votes: 6997,
      game_name: 'The Witcher 3: Wild Hunt',
      avg_percent: 25
    },
    { total_votes: 5942, game_name: 'Portal 2', avg_percent: 25 },
    ...
  ]
*/
function runQuery16() {
  const query = `
  db = db.getSiblingDB("rawg");

  const res = db.games.aggregate([

    /* rozbalí pole ratings a vytvoří kombinaci pro každý element */
    { $unwind: "$ratings" },

    /* seskupí záznamy podle jména hry a vypočtě celkový počet hlasů a průměr procent jedné skupiny */
    {
      $group: {
        _id: "$name",
        total_votes: { $sum: "$ratings.count" },
        avg_percent: { $avg: "$ratings.percent" } // :)
      }
    },

    /* vybere pouze dané pole */
    {
      $project: {
        _id: 0,
        game_name: "$_id",
        total_votes: 1,
        avg_percent: { $round: ["$avg_percent", 2] } // zaokrouhlí na 2 desetinná místa
      }
    },

    /* seřadí výsledky sestupně podle celkového počtu hodnocení */
    { $sort: { total_votes: -1 } }
  ]);

  print(res);`;
  const defaultHost = "rawg-router-01";
  const defaultPort = 27017;
  executeQuery(query, 16, defaultHost, defaultPort);
}

/* KATEGORIE 3 - Nested (embedded) dokumenty (i bez lookup) */
/* PŘÍKLAD 17: Zobrazit seznam her, které spadají pod jednotlivá alternativní jména */
/* POPIS: v rámci definice dotazu */
/* VÝSTUP
  [
    {
      game_count: 2,
      full_names: [
        'S.T.A.L.K.E.R.: Clear Sky',
        'S.T.A.L.K.E.R.: Shadow of Chernobyl'
      ],
      alternative_name: 'STALKER'
    },
    {
      game_count: 2,
      full_names: [ 'The Walking Dead: Season 2', 'The Walking Dead: Season 1' ],
      alternative_name: 'walking dead'
    },
    ...
  ]
*/
function runQuery17() {
  const query = `
  db = db.getSiblingDB("rawg");

  const res = db.games.aggregate([

    /* rozbalí vnitřní pole alternativních jmen a vytvoří nový záznam pro každý element */
    { $unwind: "$alternative_names" },

    /* seskupí záznamy podle jednotlivých alternativních jmen a vypočte celkový počet her ve skupině a vytvoří seznam her ve skupině */
    {
      $group: {
        _id: "$alternative_names",
        game_count: { $sum: 1 },
        full_names: { $addToSet: "$name" }
      }
    },

    /* vybere pouze dané pole ze záznamu a odstraní automatické _id */
    {
      $project: {
        alternative_name: "$_id",
        game_count: 1,
        full_names: 1,
        _id: 0
      }
    },

    /* seřadí záznamy podle počtu her sestupně */
    { $sort: { game_count: -1 } },

    /* limituje počet záznamů na max 10 */
    { $limit: 10 }
  ]);

  print(res);`;
  const defaultHost = "rawg-router-01";
  const defaultPort = 27017;
  executeQuery(query, 17, defaultHost, defaultPort);
}

/* KATEGORIE 3 - Nested (embedded) dokumenty (i bez lookup) */
/* PŘÍKLAD 18: Vytvořit kombinace požadavů na výkon u hry ku platformě a vypsat velikost každé ze skupin */
/* POPIS: v rámci definice dotazu */
/* VÝSTUP
  [
    { count: 10669, has_minimum: false, has_recommended: false },
    { count: 5464, has_minimum: true, has_recommended: false },
    { count: 3931, has_minimum: true, has_recommended: true },
    { count: 6, has_minimum: false, has_recommended: true }
  ]
*/
function runQuery18() {
  const query = `
  db = db.getSiblingDB("rawg");

  const res = db.games_platforms.aggregate([

    /* přidáme nová pole udávající jestli má / nemá definovené minimální / doporučené požadavky */
    {
      $addFields: {
        has_min: {
          $cond: [

            /* ternární operace ()?: */
            { $ne: [{ $ifNull: ["$requirements.minimum", null] }, null] }, true, false
          ]
        },
        has_rec: {
          $cond: [

            /* ternární operace ()?: */
            { $ne: [{ $ifNull: ["$requirements.recommended", null] }, null] }, true, false
          ]
        }
      }
    },

    /* seskupint záznamy podle vytvořených polí jestli májí / nemají požadavky systém a vypočte celkový počet ve skupině */
    {
      $group: {
        _id: { has_min: "$has_min", has_rec: "$has_rec" },
        count: { $sum: 1 }
      }
    },

    /* vybere pouze daná pole záznamu a filtruje _id */
    {
      $project: {
        _id: 0,
        has_minimum: "$_id.has_min",
        has_recommended: "$_id.has_rec",
        count: 1
      }
    },

    /* seřadí záznamy podle počtu sestupně */
    { $sort: { count: -1 } }
  ]);

  print(res);`;
  const defaultHost = "rawg-router-01";
  const defaultPort = 27017;
  executeQuery(query, 18, defaultHost, defaultPort);
}

/* KATEGORIE 4 - Práce s Indexy */
/* PŘÍKLAD 19: Vytvořit partial index na hrách která mají alespoň průměrné hodnocení a porovnat výkon s a bez */
/* POPIS: v rámci definice dotazu */
/* VÝSTUP
  Index zatím neexistoval nebo již byl smazán.
  Dotaz před vytvořením indexu:
  Execution time (ms): 4
  Documents examined: 6000
  Vytváření partial indexu...
  Index vytvořen: released_partial_rating_positive
  Dotaz po vytvoření indexu:
  Execution time (ms): 2
  Documents examined: 1030
  Celkový počet dokumentů, které odpovídají filtru:
  Odpovídající dokumenty: 1030
*/
function runQuery19() {
  const query = `
  db = db.getSiblingDB("rawg");

  /* definujeme podmínky pro hledání her */
  const filter = {
    released: { $gte: "2019-01-01" },
    rating: { $gt: 2 }
  };

  /* smažeme index pro vytvoření běhu bez indexu (pokud existuje) */
  try {
    db.games.dropIndexes("released_partial_rating_positive");
    print("Smazán existující textový index:", indexName);
  } catch (e) {
    print("Index zatím neexistoval nebo již byl smazán.");
  }
  
  /* spustíme hledání a řeťezíme s explain abychom získali statistiku o hledání */
  print("Dotaz před vytvořením indexu:");
  const before = db.games.find(filter).explain("executionStats");
  print("Execution time (ms):", before.executionStats.executionTimeMillis);
  print("Documents examined:", before.executionStats.totalDocsExamined);

  print("Vytváření partial indexu...");
  const res = db.games.createIndex(
    { released: 1 },
    {
      name: "released_partial_rating_positive",
      partialFilterExpression: { rating: { $gt: 2 } }
    }
  );
  print("Index vytvořen:", res);

  /* spustíme hledání a řeťezíme s explain abychom získali statistiku o hledání */
  print("Dotaz po vytvoření indexu:");
  const after = db.games.find(filter).explain("executionStats");
  print("Execution time (ms):", after.executionStats.executionTimeMillis);
  print("Documents examined:", after.executionStats.totalDocsExamined);

  /* vypíšeme celkový počet záznamů odpovídajících filtru abychom je mohli porovnat se statistikami */
  print("Celkový počet dokumentů, které odpovídají filtru:");
  const matchingCount = db.games.countDocuments(filter);
  print("Odpovídající dokumenty:", matchingCount);
  `;
  const defaultHost = "rawg-router-01";
  const defaultPort = 27017;
  executeQuery(query, 19, defaultHost, defaultPort);
}

/* KATEGORIE 4 - Práce s Indexy */
/* PŘÍKLAD 20: Vytvořit fulltext index a předvést jeho využití v praxi */
/* POPIS: v rámci definice dotazu */
/* VÝSTUP
  Index zatím neexistoval nebo již byl smazán.
  Vytvářím nový textový index...
  Vytvořen: text_index_name_description
  Výsledky fulltext vyhledávání pro 'witcher':
  [
    {
      _id: ObjectId('682d70ae0ac61041c878c70f'),
      name: 'The Witcher Adventure Game',
      rating: 3.02,
      score: 1.6291666666666664
    },
    {
      _id: ObjectId('682d70ae0ac61041c878cd41'),
      name: 'The Witcher Goodies Collection',
      rating: 3.75,
      score: 1.5885416666666665
    },
    ...
  ]
*/
function runQuery20() {
  const query = `
  db = db.getSiblingDB("rawg");

  const indexName = "text_index_name_description";

  /* smažeme index pokud existuje abychom ho mohli vytvořit */
  try {
    db.games.dropIndex(indexName);
    print("Smazán existující textový index:", indexName);
  } catch (e) {
    print("Index zatím neexistoval nebo již byl smazán.");
  }

  /* vytvoříme nový (složený) fulltext index na jménu a popisu hry */
  print("Vytvářím nový textový index...");
  const created = db.games.createIndex(
    { name: "text", description_raw: "text" },
    { name: indexName }
  );
  print("Vytvořen:", created);

  const results = db.games.find(

    /* použijeme fulltext hledání v dotazu */
    { $text: { $search: "witcher" } },

    /* vybereme jméno, hodnocení hry a skóre výsledku, tedy jak moc odpovídá hledanému paramentru */
    {
      score: { $meta: "textScore" },
      name: 1,
      rating: 1
    }

  /* seřadíme od záznamů co odpovídají hledání v největší míře */
  ).sort({ score: { $meta: "textScore" } }).limit(5);

  print("Výsledky fulltext vyhledávání pro 'witcher':");
  print(results.toArray());
  `;
  const defaultHost = "rawg-router-01";
  const defaultPort = 27017;
  executeQuery(query, 20, defaultHost, defaultPort);
}

/* KATEGORIE 4 - Práce s Indexy */
/* PŘÍKLAD 21: Vytvoření sparse indexu na pole co nemusí vždy existovat */
/* POPIS: v rámci definice dotazu */
/* VÝSTUP
  Index ještě neexistoval nebo již byl smazán.
  Dotaz před vytvořením indexu:
  Execution time (ms): 3
  Documents examined: 6000
  Vytvářím nový sparse index...
  Index vytvořen: metacritic_sparse_index
  Dotaz po vytvoření indexu:
  Execution time (ms): 2
  Documents examined: 1285
  Celkový počet dokumentů odpovídajících filtru:
  Odpovídající dokumenty: 1285
*/
function runQuery21() {
  const query = `
  db = db.getSiblingDB("rawg");

  /* definujeme podmínky pro hledání a jméno indexu */
  const filter = { metacritic: { $gte: 80 } };
  const indexName = "metacritic_sparse_index";

  /* smažeme index pokud existuje, abychom ho mohli vytvořit */
  try {
    db.games.dropIndex(indexName);
    print("Smazán starý index:", indexName);
  } catch (e) {
    print("Index ještě neexistoval nebo již byl smazán.");
  }

  /* spustíme hledání a řeťezíme s explain abychom získali statistiku o hledání */
  print("Dotaz před vytvořením indexu:");
  const before = db.games.find(filter).explain("executionStats");
  print("Execution time (ms):", before.executionStats.executionTimeMillis);
  print("Documents examined:", before.executionStats.totalDocsExamined);

  /* vytvoříme sparse indexe na poli metacritics */
  print("Vytvářím nový sparse index...");
  const res = db.games.createIndex({ metacritic: 1 }, { sparse: true, name: indexName });
  print("Index vytvořen:", res);

  /* spustíme hledání a řeťezíme s explain abychom získali statistiku o hledání */
  print("Dotaz po vytvoření indexu:");
  const after = db.games.find(filter).explain("executionStats");
  print("Execution time (ms):", after.executionStats.executionTimeMillis);
  print("Documents examined:", after.executionStats.totalDocsExamined);

  /* vypíšeme celkový počet záznamů odpovídajících filtru abychom je mohli porovnat se statistikami */
  print("Celkový počet dokumentů odpovídajících filtru:");
  const matchCount = db.games.countDocuments(filter);
  print("Odpovídající dokumenty:", matchCount);
  `;
  const defaultHost = "rawg-router-01";
  const defaultPort = 27017;
  executeQuery(query, 21, defaultHost, defaultPort);
}

/* KATEGORIE 4 - Práce s Indexy */
/* PŘÍKLAD 22: Vytvořit unikátní složený index a pokusit se o porušení konzistence podmínky jedinečnosti */
/* POPIS: v rámci definice dotazu */
/* VÝSTUP
  Index zatím neexistoval nebo již byl smazán.
  Unique compound index vytvořen: unique_id_slug
  Záměrná kolize zachycena: Document failed validation
*/
function runQuery22() {
  const query = `
  db = db.getSiblingDB("rawg");

  const indexName = "unique_id_slug";

  /* smažeme složený unikátní index pokud již existuje, abychom ho mohli vytvořit */
  try {
    db.games.dropIndex(indexName);
    print("Odstraněn starý index:", indexName);
  } catch (e) {
    print("Index zatím neexistoval nebo již byl smazán.");
  }

  /* vytvoříme unikátní složený index na polích id a slug */
  try {
    const created = db.games.createIndex({ id: 1, slug: 1 }, { unique: true, name: indexName });
    print("Unique compound index vytvořen:", created);
  } catch (e) {
    print("Chyba při vytváření indexu:", e.message);
  }

  /* pokusíme se porušit konzistenci vložením duplicitního záznamu, prvního který nám přijde pod ruku */
  const one = db.games.findOne({ id: { $exists: true }, slug: { $exists: true } });
  if (one) {
    try {
      db.games.insertOne({ id: one.id, slug: one.slug });
      print("Duplikát vložen (nemělo by se stát)!");
    } catch (e) {
      print("Záměrná kolize zachycena:", e.codeName || e.message);
    }
  } else {
    print("Nebyl nalezen žádný vhodný záznam pro simulaci duplicity.");
  }
  `;
  const defaultHost = "rawg-router-01";
  const defaultPort = 27017;
  executeQuery(query, 22, defaultHost, defaultPort);
}

/* KATEGORIE 4 - Práce s Indexy */
/* PŘÍKLAD 23: Vytvořit dotaz s explicitním hintem a porovnat výkon bez */
/* POPIS: v rámci definice dotazu */
/* VÝSTUP
  Index na "released" neexistuje. Očekáván horší výsledek hintu.
  Porovnání dotazu s a bez hint:
  S hintem:
  Execution time (ms): 6
  Total docs examined: 5521
  Total index keys examined: 5521
  Used index: N/A
  Bez hintu:
  Execution time (ms): 3
  Total docs examined: 6000
  Total index keys examined: 0
  Used index: N/A
*/
function runQuery23() {
  const query = `
  db = db.getSiblingDB("rawg");

  const indexName = "released_partial_rating_positive";

  /* zjistíme jestli existuje index pro pole released */
  const indexExists = db.games.getIndexes().some(i => i.name === indexName);
  if (!indexExists) print("Index na \\"released\\" existuje. Očekáván lepší výsledek hintu.")
  else print("Index na \\"released\\" neexistuje. Očekáván horší výsledek hintu.") 

  /* definuje podmínky pro hledání */
  const filter = { released: { $gte: "2019-01-01" } };

  /* provedeme hledání s a bez hintu a v obou případech řeťezíme na explain pro získání statistik běhu */
  const withHint = db.games.find(filter).hint({ released: 1 }).explain("executionStats");
  const noHint = db.games.find(filter).explain("executionStats");

  print("Porovnání dotazu s a bez hint:");

  print("S hintem:");
  print("Execution time (ms):", withHint.executionStats.executionTimeMillis);
  print("Total docs examined:", withHint.executionStats.totalDocsExamined);
  print("Total index keys examined:", withHint.executionStats.totalKeysExamined);
  print("Used index:", withHint.queryPlanner.winningPlan.inputStage?.indexName || "N/A");

  print("Bez hintu:");
  print("Execution time (ms):", noHint.executionStats.executionTimeMillis);
  print("Total docs examined:", noHint.executionStats.totalDocsExamined);
  print("Total index keys examined:", noHint.executionStats.totalKeysExamined);
  print("Used index:", noHint.queryPlanner.winningPlan.inputStage?.indexName || "N/A");
  `;
  const defaultHost = "rawg-router-01";
  const defaultPort = 27017;
  executeQuery(query, 23, defaultHost, defaultPort);
}

/* KATEGORIE 4 - Práce s Indexy */
/* PŘÍKLAD 24: Ukázka jak funguje mazání indexů v mongodb */
/* POPIS: v rámci definice dotazu */
/* VÝSTUP
  Indexy před smazáním:
  _id_, id_1, released_partial_rating_positive, text_index_name_description, metacritic_sparse_index, unique_id_slug - počet: 6
  Indexy po defaultním mazání:
  _id_, id_1, unique_id_slug - počet: 3
  Indexy po konkrétním mazání:
  _id_, id_1 - počet: 2
*/
// * má smysl jen v návaznosti na předchozích index dotazech
function runQuery24() {
  const query = `
  db = db.getSiblingDB("rawg");

  /* vezme seznam indexů a vrátí pro výpis jen jejich jména a počet */
  const formatIndexNames = (indexes) => {
    const names = indexes.map(i => i.name).join(", ");
    return \`\${names} - počet: \${indexes.length}\`;
  };

  /* získáme seznam indexů před defaultním mazáním indexů (bez parametru) */
  const before = db.games.getIndexes();
  print("Indexy před smazáním:");
  print(formatIndexNames(before));

  /* smažeme pouze všechny index které neslouží k jednoznačné identifikaci */
  db.games.dropIndexes();

  /* získáme seznam indexů po defaultním mazáním indexů (bez parametru) */
  const after1 = db.games.getIndexes();
  print("Indexy po defaultním mazání:");
  print(formatIndexNames(after1));

  /* smažeme unikátní klíč na id a slugu hry, který se v defaultním fungování nesmaže */
  try {
    db.games.dropIndex("unique_id_slug");
  } catch (e) {
    print("Index 'unique_id_slug' už byl smazán nebo neexistuje.");
  }

  /* získáme seznam indexů po konkrétním mazáním indexů (bez parametru) */
  const after2 = db.games.getIndexes();
  print("Indexy po konkrétním mazání:");
  print(formatIndexNames(after2));
  `;
  const defaultHost = "rawg-router-01";
  const defaultPort = 27017;
  executeQuery(query, 24, defaultHost, defaultPort);
}

/* KATEGORIE 5 - Práce se stavem databáze */
/* PŘÍKLAD 25: Získat základní informace o shardingu na clusteru */
/* POPIS: v rámci definice dotazu */
/* VÝSTUP
  Počet shardů: 3
  Názvy shardů:
  - rs-shard-01
  - rs-shard-02
  - rs-shard-03
  Rozdělení dat podle kolekcí a shardů:
  Kolekce: config.system.sessions
    - rs-shard-01
      - počet dokumentů:  438
      - velikost v bytech:  56940
  Kolekce: rawg.developers
    - rs-shard-01
      - počet dokumentů:  148800
      - velikost v bytech:  28718400
  Kolekce: rawg.games
    - rs-shard-01
      - počet dokumentů:  6000
      - velikost v bytech:  24684000
  Balancer:
  - Povolený: ANO
*/
function runQuery25() {
  const query = `
  db = db.getSiblingDB("admin");

  /* získáme objekt popisující současný stav sharding na clusteru */
  const shInfo = sh.status().value;

  /* vypíšeme počet a jména shardů */
  const shards = shInfo.shards || [];
  print("Počet shardů:", shards.length);
  print("Názvy shardů:");
  shards.forEach(s => print(" -", s._id));

  /* vypíšeme distribuce shardovaných kolekcí */
  const distributions = shInfo.shardedDataDistribution || [];
  print("Rozdělení dat podle kolekcí a shardů:");
  distributions.forEach(nsInfo => {
    print("Kolekce:", nsInfo.ns);

    (nsInfo.shards || []).forEach(shard => {
      print("   -", shard.shardName);
      if (shard.numOwnedDocuments !== undefined) print("     -", "počet dokumentů: ", shard.numOwnedDocuments)
      if (shard.ownedSizeBytes !== undefined) print("     -", "velikost v bytech: ", shard.ownedSizeBytes)
    });
  });

  /* vypíšeme stav balanceru */
  const balancer = shInfo.balancer || {};
  print("Balancer:");
  print(" - Povolený:", balancer["Currently enabled"] === "yes" ? "ANO" : "NE");
  `;
  const defaultHost = "rawg-router-01";
  const defaultPort = 27017;
  executeQuery(query, 25, defaultHost, defaultPort);
}

/* KATEGORIE 5 - Práce se stavem databáze */
/* PŘÍKLAD 26: Získat základní informace o vybraném replikačním setu na clusteru */
/* POPIS: v rámci definice dotazu */
/* VÝSTUP
  Členové replikačního setu:
  - rawg-shard-01-a:27017
    Stav: PRIMARY
    Poslední optime: 5/21/2025, 8:00:13 AM
  - rawg-shard-01-b:27017
    Stav: SECONDARY
    Poslední optime: 5/21/2025, 8:00:13 AM
  - rawg-shard-01-c:27017
    Stav: SECONDARY
    Poslední optime: 5/21/2025, 8:00:13 AM
  PRIMARY: rawg-shard-01-a:27017
    Optime: 5/21/2025, 8:00:13 AM
  - rawg-shard-01-b:27017 | Stav: SECONDARY | Zpoždění: 0 s
  - rawg-shard-01-c:27017 | Stav: SECONDARY | Zpoždění: 0 s
  Replikační informace načteny.
*/
function runQuery26() {
  const query = `
  db = db.getSiblingDB("admin");

  /* získáme objekt popisující současný stav replikace na rs */
  const status = rs.status();

  /* vypíšeme základní informace o replikačním záznamu */
  print("Replikační stav pro replica set:", status.set);
  print("Čas načtení:", new Date(status.date).toLocaleString());

  const members = status.members || [];

  /* vypíšeme základní informace o každém z členů rs */
  print("Členové replikačního setu:");
  members.forEach(m => {
    print(" -", m.name);
    print("   Stav:", m.stateStr);
    print("   Poslední optime:", m.optimeDate ? new Date(m.optimeDate).toLocaleString() : "N/A");
    if (m.health === 0) {
      print("     Tento člen je nedostupný (DOWN)");
    }
  });

  /* vypíšeme hierarchický přehled rs pokud existuje */
  const primary = members.find(m => m.stateStr === "PRIMARY");
  if (primary) {
    print("PRIMARY:", primary.name);
    print("   Optime:", new Date(primary.optimeDate).toLocaleString());

    members
      .filter(m => m.name !== primary.name)
      .forEach(m => {
        const delay = m.optimeDate && primary.optimeDate
          ? (new Date(primary.optimeDate) - new Date(m.optimeDate)) / 1000
          : null;
        print(" -", m.name, "| Stav:", m.stateStr, "| Zpoždění:", delay !== null ? delay + " s" : "N/A");
      });
  } else {
    print("Nebyl nalezen žádný PRIMARY člen.");
  }

  print("Replikační informace načteny.");
  `;
  const defaultHost = "rawg-shard-01-a"; // nebo jiný PRIMARY z daného shardu
  const defaultPort = 27017;
  executeQuery(query, 26, defaultHost, defaultPort);
}

/* KATEGORIE 5 - Práce se stavem databáze */
/* PŘÍKLAD 27: Vypsat jestli je daný node primární ve svém rs a případně vypsat kdo je primární */
/* POPIS: v rámci definice dotazu */
/* VÝSTUP
  Tento uzel je SECONDARY: rawg-shard-01-c:27017
  PRIMARY je: rawg-shard-01-a:27017
*/
function runQuery27() {
  const query = `
  db = db.getSiblingDB("admin");

  const im = db.runCommand({ isMaster: 1 });
  if (im.ismaster) {
    print("Tento uzel je PRIMARY:", im.me);
  } else {
    print("Tento uzel je SECONDARY:", im.me);
    print("PRIMARY je:", im.primary);
  }
  `;
  const defaultHost = "rawg-shard-01-c"; // třeba záměrně SECONDARY
  const defaultPort = 27017;
  executeQuery(query, 27, defaultHost, defaultPort);
}

/* KATEGORIE 5 - Práce se stavem databáze */
/* PŘÍKLAD 28: Graceful změna primary v daném rs */
/* POPIS: v rámci definice dotazu */
/* VÝSTUP
  Tento uzel bude odstoupen jako PRIMARY (stepDown)...
  Čekám na nového PRIMARY...
  Nový PRIMARY nalezen: rawg-shard-01-b:27017
*/
function runQuery28() {
  const query = `
  db = db.getSiblingDB("admin");

  /* definujeme parametry pro předání statusu master/primary */
  const STEP_DOWN_COOLDOWN = 30; // s
  const STEP_DOWN_TIMEOUT = 15; // s

  const waitForNewPrimary = (timeoutSeconds = 15, intervalMs = 1000) => {
    const start = new Date();

    /* zajistí že nebude čekat déle, než je doba daná primary k odstoupení */
    while ((new Date() - start) / 1000 < timeoutSeconds) {
      try {
        /* zjistíme jestli už byl zvolen nový primary */
        const status = rs.status();
        const primary = status.members.find(m => m.stateStr === "PRIMARY");
        if (primary && primary.health === 1) {
          print("Nový PRIMARY nalezen:", primary.name);
          return;
        }
      } catch (e) {
        // rs.status může dočasně selhat během přechodu
      }

      print("Čekám na nového PRIMARY...");
      sleep(intervalMs);
    }

    print("Nový PRIMARY se neobjevil v časovém limitu.");
  };

  try {

    /* spustíme metodu, která požádá primary node, aby odstoupil ze své role a nemohl se jím stát po danou dobu poté */
    print("Tento uzel bude odstoupen jako PRIMARY (stepDown)...");
    rs.stepDown(STEP_DOWN_COOLDOWN, STEP_DOWN_TIMEOUT);
  } catch (e) {
    print("Chyba při stepDown (možná nejsem PRIMARY):", e.codeName || e.message);
  }

  /* vyčká dokud nedojde ke změně primary nodu */
  waitForNewPrimary(STEP_DOWN_TIMEOUT, 1000);
  `;
  const defaultHost = "rawg-shard-01-a"; // musí být aktuální PRIMARY
  const defaultPort = 27017;
  executeQuery(query, 28, defaultHost, defaultPort);
}

/* KATEGORIE 5 - Práce se stavem databáze */
/* PŘÍKLAD 29: Zobrazit základní informace o dané kolekci */
/* POPIS: v rámci definice dotazu */
/* VÝSTUP
  Kolekce není shardovaná.
  Počet dokumentů: 83486
  Velikost dat: 18023647 bytes
  Velikost indexů: 3170304 bytes
  Průměrná velikost dokumentu: 215 B
*/
function runQuery29() {
  const query = `
  const dbRawg = db.getSiblingDB("rawg");
  const stats = dbRawg.games.stats();

  const isSharded = !!stats.sharded;

  if (!isSharded) {

    /* pokud není shardovaná, vypíšeme pouze základní informace */
    print("Kolekce není shardovaná.");
    print("Počet dokumentů:", stats.count);
    print("Velikost dat:", stats.size, "bytes");
    print("Velikost indexů:", stats.totalIndexSize, "bytes");
    print("Průměrná velikost dokumentu:", stats.avgObjSize, "B");
  } else {

    /* pokud je shardovaný, vypíšeme informace o každém shardu */
    print("Kolekce je shardovaná přes", Object.keys(stats.shards).length, "shardů:");
    let totalCount = 0;
    let totalDataSize = 0;
    let totalIndexSize = 0;

    Object.entries(stats.shards).forEach(([shard, data]) => {
      print("Shard:", shard);
      print("  - Počet dokumentů:", data.count);
      print("  - Velikost dat:", data.size, "B");
      print("  - Velikost indexů:", data.totalIndexSize, "B");
      totalCount += data.count;
      totalDataSize += data.size;
      totalIndexSize += data.totalIndexSize;
    });

    print("\\n Souhrn:");
    print("Celkový počet dokumentů:", totalCount);
    print("Celková velikost dat:", totalDataSize, "B");
    print("Celková velikost indexů:", totalIndexSize, "B");
  }
  `;
  const defaultHost = "rawg-router-01";
  const defaultPort = 27017;
  executeQuery(query, 29, defaultHost, defaultPort);
}

/* KATEGORIE 5 - Práce se stavem databáze */
/* PŘÍKLAD 30: Simulace ungraceful shutdownu vybraného nodu rs (AKTUÁLNÍHO!) */
/* POPIS: v rámci definice dotazu */
/* VÝSTUP
  Opravdu chceš shodit tento server (y/n)? y
  Zabíjím mongod (PID 79)...
  mongod proces úspěšně ukončen.
*/
function runQuery30() {
  const { spawnSync } = require("child_process");
  const readline = require("readline-sync");

  /* vytvoříme v konzili dotaz jestli si opravu uživatel přeje akci provést */
  const answer = readline.question("Opravdu chceš shodit tento server (y/n)? ");
  if (answer.toLowerCase() !== "y") {
    console.log("Akce zrušena.");
    return;
  }

  /* pokusíme se najít PID procesu mongod */
  const pidResult = spawnSync("pgrep", ["-f", "mongod"], {
    encoding: "utf-8",
  });
  if (pidResult.status !== 0 || !pidResult.stdout.trim()) {
    console.error("Nepodařilo se najít PID mongod procesu.");
    return;
  }

  /* z výsledku hledání vybereme první instanci převedenou na int */
  const pids = pidResult.stdout
    .trim()
    .split("\n")
    .map((p) => parseInt(p));
  const targetPid = pids[0];

  if (!targetPid || isNaN(targetPid)) {
    console.error("Nevalidní PID.");
    return;
  }

  /* pokusíme se ukončit mongod proces pomocí nalezeného PID s příkazem kill */
  console.log(`Zabíjím mongod (PID ${targetPid})...`);
  const killResult = spawnSync("kill", ["-9", `${targetPid}`], {
    stdio: "inherit",
  });

  /* pokud vrátí exit status 0 měl by být v pořádku vypnutý */
  if (killResult.status === 0) {
    console.log("mongod proces úspěšně ukončen.");
  } else {
    console.error("Nepodařilo se mongod proces ukončit.");
  }
}

const queries = {
  1: runQuery1,
  2: runQuery2,
  3: runQuery3,
  4: runQuery4,
  5: runQuery5,
  6: runQuery6,
  7: runQuery7,
  8: runQuery8,
  9: runQuery9,
  10: runQuery10,
  11: runQuery11,
  12: runQuery12,
  13: runQuery13,
  14: runQuery14,
  15: runQuery15,
  16: runQuery16,
  17: runQuery17,
  18: runQuery18,
  19: runQuery19,
  20: runQuery20,
  21: runQuery21,
  22: runQuery22,
  23: runQuery23,
  24: runQuery24,
  25: runQuery25,
  26: runQuery26,
  27: runQuery27,
  28: runQuery28,
  29: runQuery29,
  30: runQuery30,
};

const fn = queries[argv.query];
if (fn) {
  fn();
} else {
  console.error(`Dotaz č. ${argv.query} není implementovaný.`);
}
