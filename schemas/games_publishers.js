module.exports = {
  validator: {
    $jsonSchema: {
      bsonType: "object",
      required: ["publisher_id", "game_id"],
      properties: {
        _id: { bsonType: "objectId" },
        publisher_id: {
          bsonType: "int",
          description: "ID vydavatele",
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
