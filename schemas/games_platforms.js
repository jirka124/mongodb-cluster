module.exports = {
  validator: {
    $jsonSchema: {
      bsonType: "object",
      required: ["released_at", "requirements", "platform_id", "game_id"],
      properties: {
        _id: { bsonType: "objectId" },
        released_at: {
          bsonType: ["string", "null"],
          pattern: "^\\d{4}-\\d{2}-\\d{2}$",
          description: "Datum vydání ve formátu YYYY-MM-DD",
        },
        requirements: {
          bsonType: "object",
          properties: {
            minimum: { bsonType: "string" },
            recommended: { bsonType: "string" },
            devices: { bsonType: "string" },
          },
          additionalProperties: false,
        },
        platform_id: {
          bsonType: "int",
          description: "ID platformy",
        },
        game_id: {
          bsonType: "int",
          description: "ID hry",
        },
      },
      additionalProperties: false,
    },
  },
};
