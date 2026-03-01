module.exports = {
  validator: {
    $jsonSchema: {
      bsonType: "object",
      required: ["genre_id", "game_id"],
      properties: {
        _id: { bsonType: "objectId" },
        genre_id: {
          bsonType: "int",
          description: "ID žánru",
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
