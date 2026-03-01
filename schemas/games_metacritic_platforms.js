module.exports = {
  validator: {
    $jsonSchema: {
      bsonType: "object",
      required: ["metascore", "url", "platform_id", "game_id"],
      properties: {
        _id: { bsonType: "objectId" },
        metascore: {
          bsonType: "int",
          minimum: 0,
          maximum: 100,
          description: "Metacritic skóre (0–100)",
        },
        url: {
          bsonType: ["string", "null"],
          pattern: "^https?://",
          description: "Odkaz na hru na Metacritic",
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
