module.exports = {
  validator: {
    $jsonSchema: {
      bsonType: "object",
      required: ["tag_id", "game_id"],
      properties: {
        _id: { bsonType: "objectId" },
        tag_id: {
          bsonType: "int",
          description: "ID tagu",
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
