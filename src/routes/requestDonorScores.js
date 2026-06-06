const { Router } = require("express");
const { ScanCommand, GetCommand, PutCommand, UpdateCommand, DeleteCommand, QueryCommand } = require("@aws-sdk/lib-dynamodb");
const docClient = require("../config/db");

const TABLE = "bloodbridge_request_donor_scores";
const PK = "request_id";
const SK = "donor_id";
const router = Router();

router.get("/", async (req, res) => {
  const result = await docClient.send(new ScanCommand({ TableName: TABLE }));
  res.json({ items: result.Items, lastEvaluatedKey: result.LastEvaluatedKey });
});

router.get("/:requestId/:donorId", async (req, res) => {
  const result = await docClient.send(new GetCommand({
    TableName: TABLE, Key: { [PK]: Number(req.params.requestId), [SK]: req.params.donorId },
  }));
  result.Item ? res.json(result.Item) : res.status(404).json({ error: "Not found" });
});

router.get("/:requestId", async (req, res) => {
  const result = await docClient.send(new QueryCommand({
    TableName: TABLE,
    KeyConditionExpression: "#pk = :pk",
    ExpressionAttributeNames: { "#pk": PK },
    ExpressionAttributeValues: { ":pk": Number(req.params.requestId) },
  }));
  res.json({ items: result.Items });
});

router.post("/", async (req, res) => {
  await docClient.send(new PutCommand({ TableName: TABLE, Item: req.body }));
  res.status(201).json(req.body);
});

router.put("/:requestId/:donorId", async (req, res) => {
  const key = { [PK]: Number(req.params.requestId), [SK]: req.params.donorId };
  const updates = Object.entries(req.body).filter(([k]) => k !== PK && k !== SK);
  const expr = "SET " + updates.map(([k], i) => `#k${i} = :v${i}`).join(", ");
  const names = Object.fromEntries(updates.map(([k], i) => [`#k${i}`, k]));
  const values = Object.fromEntries(updates.map(([k, v], i) => [`:v${i}`, v]));
  const result = await docClient.send(new UpdateCommand({
    TableName: TABLE, Key: key,
    UpdateExpression: expr, ExpressionAttributeNames: names, ExpressionAttributeValues: values,
    ReturnValues: "ALL_NEW",
  }));
  res.json(result.Attributes);
});

router.delete("/:requestId/:donorId", async (req, res) => {
  await docClient.send(new DeleteCommand({
    TableName: TABLE, Key: { [PK]: Number(req.params.requestId), [SK]: req.params.donorId },
  }));
  res.json({ deleted: true });
});

module.exports = router;
