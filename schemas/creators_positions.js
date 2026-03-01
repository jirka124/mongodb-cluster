module.exports = {
  validator: {
    $jsonSchema: {
      bsonType: "object",
      required: ["creator_id", "position_id"],
      properties: {
        _id: { bsonType: "objectId" },
        creator_id: {
          bsonType: "int",
          description: "ID tvůrce",
        },
        position_id: {
          bsonType: "int",
          description: "ID role tvůrce",
        },
      },
      additionalProperties: false,
    },
  },
};
