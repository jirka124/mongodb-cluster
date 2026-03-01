module.exports = {
  validator: {
    $jsonSchema: {
      bsonType: "object",
      required: ["id", "name", "slug", "games_count", "image_background"],
      properties: {
        _id: { bsonType: "objectId" },
        id: { bsonType: "int", description: "Unique platform ID" },
        name: { bsonType: "string", description: "Platform name" },
        slug: { bsonType: "string", description: "URL-friendly identifier" },
        games_count: {
          bsonType: "int",
          description: "Number of games on this platform",
        },
        image_background: {
          bsonType: "string",
          description: "Background image URL",
        },
        image: {
          bsonType: ["string", "null"],
          description: "Optional image URL or null",
        },
        year_start: {
          bsonType: ["int", "null"],
          description: "Year the platform was launched",
        },
        year_end: {
          bsonType: ["int", "null"],
          description: "Year the platform was discontinued",
        },
      },
      additionalProperties: false,
    },
  },
};
