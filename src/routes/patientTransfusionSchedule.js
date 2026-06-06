const { Router } = require("express");
const { ScanCommand, GetCommand, PutCommand, UpdateCommand, DeleteCommand, QueryCommand } = require("@aws-sdk/lib-dynamodb");
const docClient = require("../config/db");

const TABLE = "bloodbridge_patient_transfusion_schedule";
const PK = "patient_id";
const SK = "id";
const router = Router();

router.get("/", async (req, res) => {
  const result = await docClient.send(new ScanCommand({ TableName: TABLE }));
  res.json({ items: result.Items, lastEvaluatedKey: result.LastEvaluatedKey });
});

router.get("/:patientId/:id", async (req, res) => {
  const result = await docClient.send(new GetCommand({
    TableName: TABLE, Key: { [PK]: req.params.patientId, [SK]: Number(req.params.id) },
  }));
  result.Item ? res.json(result.Item) : res.status(404).json({ error: "Not found" });
});

router.get("/:patientId", async (req, res) => {
  const result = await docClient.send(new QueryCommand({
    TableName: TABLE,
    KeyConditionExpression: "#pk = :pk",
    ExpressionAttributeNames: { "#pk": PK },
    ExpressionAttributeValues: { ":pk": req.params.patientId },
  }));
  res.json({ items: result.Items });
});

router.post("/", async (req, res) => {
  await docClient.send(new PutCommand({ TableName: TABLE, Item: req.body }));
  res.status(201).json(req.body);
});

router.put("/:patientId/:id", async (req, res) => {
  const key = { [PK]: req.params.patientId, [SK]: Number(req.params.id) };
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

router.delete("/:patientId/:id", async (req, res) => {
  await docClient.send(new DeleteCommand({
    TableName: TABLE, Key: { [PK]: req.params.patientId, [SK]: Number(req.params.id) },
  }));
  res.json({ deleted: true });
});

module.exports = router;
