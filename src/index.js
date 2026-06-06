require("dotenv").config();
const express = require("express");
const cors = require("cors");

const app = express();
app.use(cors());
app.use(express.json());

app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
  if (req.method !== 'GET') {
    console.log('Body:', JSON.stringify(req.body, null, 2));
  }
  next();
});

app.use("/api/donors", require("./routes/donors"));
app.use("/api/donor-eligibility", require("./routes/donorEligibility"));
app.use("/api/donor-reliability", require("./routes/donorReliability"));
app.use("/api/donor-availability", require("./routes/donorAvailability"));
app.use("/api/patients", require("./routes/patients"));
app.use("/api/bridges", require("./routes/bridges"));
app.use("/api/bridge-members", require("./routes/bridgeMembers"));
app.use("/api/bridge-readiness", require("./routes/bridgeReadiness"));
app.use("/api/patient-transfusion-schedule", require("./routes/patientTransfusionSchedule"));
app.use("/api/emergency-donor-pool", require("./routes/emergencyDonorPool"));
app.use("/api/blood-requests", require("./routes/bloodRequests"));
app.use("/api/emergency-matches", require("./routes/emergencyMatches"));
app.use("/api/request-donor-scores", require("./routes/requestDonorScores"));
app.use("/api/bridge-recommendations", require("./routes/bridgeRecommendations"));
app.use("/api/patient-matching", require("./routes/patientMatching"));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`BloodBridge API running on port ${PORT}`));
