const { Router } = require("express");
const { ScanCommand, GetCommand, PutCommand, UpdateCommand, DeleteCommand } = require("@aws-sdk/lib-dynamodb");
const docClient = require("../config/db");

const TABLE = "bloodbridge_bridge_recommendations";
const PK = "recommendation_id";
const router = Router();

router.get("/", async (req, res) => {
  const result = await docClient.send(new ScanCommand({ TableName: TABLE }));
  res.json({ items: result.Items, lastEvaluatedKey: result.LastEvaluatedKey });
});

router.get("/:id", async (req, res) => {
  const result = await docClient.send(new GetCommand({ TableName: TABLE, Key: { [PK]: Number(req.params.id) } }));
  result.Item ? res.json(result.Item) : res.status(404).json({ error: "Not found" });
});

router.post("/", async (req, res) => {
  await docClient.send(new PutCommand({ TableName: TABLE, Item: req.body }));
  res.status(201).json(req.body);
});

router.put("/:id", async (req, res) => {
  const id = Number(req.params.id);
  const updates = Object.entries(req.body).filter(([k]) => k !== PK);
  const expr = "SET " + updates.map(([k], i) => `#k${i} = :v${i}`).join(", ");
  const names = Object.fromEntries(updates.map(([k], i) => [`#k${i}`, k]));
  const values = Object.fromEntries(updates.map(([k, v], i) => [`:v${i}`, v]));
  const result = await docClient.send(new UpdateCommand({
    TableName: TABLE, Key: { [PK]: id },
    UpdateExpression: expr, ExpressionAttributeNames: names, ExpressionAttributeValues: values,
    ReturnValues: "ALL_NEW",
  }));
  res.json(result.Attributes);
});

router.delete("/:id", async (req, res) => {
  await docClient.send(new DeleteCommand({ TableName: TABLE, Key: { [PK]: Number(req.params.id) } }));
  res.json({ deleted: true });
});

module.exports = router;
