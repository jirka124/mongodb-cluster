module.exports = {
  validator: {
    $jsonSchema: {
      bsonType: "object",
      required: [
        "id",
        "name",
        "slug",
        "games_count",
        "image_background",
        "language",
      ],
      properties: {
        _id: { bsonType: "objectId" },
        id: { bsonType: "int", description: "Unique tag ID" },
        name: { bsonType: "string", description: "Name of the tag" },
        slug: { bsonType: "string", description: "URL-friendly identifier" },
        games_count: {
          bsonType: "int",
          description: "Number of games using this tag",
        },
        image_background: {
          bsonType: "string",
          description: "Background image URL",
        },
        language: {
          bsonType: "string",
          description: "Language of the tag, e.g. 'eng'",
        },
      },
      additionalProperties: false,
    },
  },
};
