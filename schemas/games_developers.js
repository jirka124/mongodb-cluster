module.exports = {
  validator: {
    $jsonSchema: {
      bsonType: "object",
      required: ["developer_id", "game_id"],
      properties: {
        _id: { bsonType: "objectId" },
        developer_id: {
          bsonType: "int",
          description: "ID vývojáře",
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
