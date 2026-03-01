module.exports = {
  validator: {
    $jsonSchema: {
      bsonType: "object",
      required: ["id", "name", "slug", "games_count"],
      properties: {
        _id: { bsonType: "objectId" },
        id: {
          bsonType: "int",
          description: "ID vývojáře",
        },
        name: {
          bsonType: "string",
          description: "Název vývojářského studia",
        },
        slug: {
          bsonType: "string",
          description: "Slug (URL identifikátor)",
        },
        games_count: {
          bsonType: "int",
          description: "Počet her od vývojáře",
        },
        image_background: {
          bsonType: ["string", "null"],
          description: "Pozadí reprezentující vývojáře",
        },
      },
      additionalProperties: false,
    },
  },
};
