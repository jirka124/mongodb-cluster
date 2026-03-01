module.exports = {
  validator: {
    $jsonSchema: {
      bsonType: "object",
      required: ["store_id", "game_id"],
      properties: {
        _id: { bsonType: "objectId" },
        store_id: {
          bsonType: "int",
          description: "ID obchodu",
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
