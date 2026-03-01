module.exports = {
  validator: {
    $jsonSchema: {
      bsonType: "object",
      required: [
        "id",
        "name",
        "domain",
        "slug",
        "games_count",
        "image_background",
      ],
      properties: {
        _id: { bsonType: "objectId" },
        id: { bsonType: "int", description: "Unique store ID" },
        name: { bsonType: "string", description: "Store name" },
        domain: { bsonType: "string", description: "Store domain name" },
        slug: { bsonType: "string", description: "URL-friendly identifier" },
        games_count: {
          bsonType: "int",
          description: "Number of games available in the store",
        },
        image_background: {
          bsonType: "string",
          description: "Background image URL",
        },
      },
      additionalProperties: false,
    },
  },
};
