module.exports = {
  validator: {
    $jsonSchema: {
      bsonType: "object",
      required: ["id", "name", "slug"],
      properties: {
        _id: { bsonType: "objectId" },
        id: {
          bsonType: "int",
          description: "Unique role ID",
        },
        name: {
          bsonType: "string",
          description: "Role name",
        },
        slug: {
          bsonType: "string",
          description: "URL-friendly identifier",
        },
      },
      additionalProperties: false,
    },
  },
};
