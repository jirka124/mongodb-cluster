module.exports = {
  validator: {
    $jsonSchema: {
      bsonType: "object",
      required: ["id", "name", "slug", "games_count"],
      properties: {
        _id: { bsonType: "objectId" },
        id: {
          bsonType: "int",
          description: "ID tvůrce",
        },
        name: {
          bsonType: "string",
          description: "Jméno tvůrce",
        },
        slug: {
          bsonType: "string",
          description: "Slug (URL identifikátor)",
        },
        image: {
          bsonType: ["string", "null"],
          description: "URL obrázku",
        },
        image_background: {
          bsonType: ["string", "null"],
          description: "URL pozadí",
        },
        games_count: {
          bsonType: "int",
          description: "Počet her s tímto tvůrcem",
        },
      },
      additionalProperties: false,
    },
  },
};
