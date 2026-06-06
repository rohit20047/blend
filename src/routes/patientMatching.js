const { Router } = require("express");
const { ScanCommand, GetCommand, PutCommand, UpdateCommand } = require("@aws-sdk/lib-dynamodb");
const crypto = require("crypto");
const docClient = require("../config/db");

const router = Router();

// Haversine formula to compute geodesic distance on the Earth's surface in kilometers
function calculateDistance(lat1, lon1, lat2, lon2) {
  const R = 6371; // Earth's radius in km
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = 
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * 
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

// Helper to format Date to "YYYY-MM-DD HH:MM:SS"
function formatCurrentDate() {
  const d = new Date();
  const pad = (num) => String(num).padStart(2, '0');
  const yyyy = d.getFullYear();
  const mm = pad(d.getMonth() + 1);
  const dd = pad(d.getDate());
  const hh = pad(d.getHours());
  const min = pad(d.getMinutes());
  const ss = pad(d.getSeconds());
  return `${yyyy}-${mm}-${dd} ${hh}:${min}:${ss}`;
}

// Helper to scan all pages of a table
async function scanAll(tableName) {
  let items = [];
  let lastEvaluatedKey = undefined;
  do {
    const result = await docClient.send(new ScanCommand({
      TableName: tableName,
      ExclusiveStartKey: lastEvaluatedKey
    }));
    items.push(...(result.Items || []));
    lastEvaluatedKey = result.LastEvaluatedKey;
  } while (lastEvaluatedKey);
  return items;
}

router.post("/match", async (req, res) => {
  const { patient_id } = req.body;

  if (!patient_id) {
    return res.status(400).json({ error: "patient_id is required in the request body" });
  }

  try {
    // 1. Fetch Patient
    const patientResult = await docClient.send(new GetCommand({
      TableName: "bloodbridge_patients",
      Key: { patient_id }
    }));

    const patient = patientResult.Item;
    if (!patient) {
      return res.status(404).json({ error: `Patient not found with id: ${patient_id}` });
    }

    if (!patient.blood_group || patient.latitude === undefined || patient.longitude === undefined) {
      return res.status(400).json({ 
        error: "Patient record is missing required fields (blood_group, latitude, or longitude)" 
      });
    }

    // 2. Fetch Active Bridge Members (to construct the exclusion list of busy donors)
    const members = await scanAll("bloodbridge_bridge_members");
    const assignedDonorIds = new Set(members.map(m => m.donor_id));

    // 3. Fetch All Donors
    const donors = await scanAll("bloodbridge_donors");

    // 4. Filter Donors
    // Criteria: Active, not already assigned to a bridge, and exact blood group match
    const eligibleDonors = donors.filter(donor => {
      const isActive = donor.active_status === "Active";
      const isNotAssigned = !assignedDonorIds.has(donor.donor_id);
      const isExactBloodMatch = donor.blood_group === patient.blood_group;
      return isActive && isNotAssigned && isExactBloodMatch;
    });

    if (eligibleDonors.length === 0) {
      return res.status(404).json({ 
        error: "No available donors found with matching blood group and no active bridge assignments" 
      });
    }

    // 5. Calculate Distance and Find the Closest Donor
    const donorsWithDistance = eligibleDonors.map(donor => {
      const dist = calculateDistance(
        patient.latitude,
        patient.longitude,
        donor.latitude,
        donor.longitude
      );
      return { ...donor, distance_km: dist };
    });

    // Sort by distance (ascending)
    donorsWithDistance.sort((a, b) => a.distance_km - b.distance_km);
    
    // Select top 8 closest donors
    const matchedDonors = donorsWithDistance.slice(0, 8);

    // 6. Establish the Bridge
    const bridgeId = "\\x" + crypto.randomBytes(32).toString("hex");
    const timestamp = formatCurrentDate();

    // Create the bridge item
    const bridgeItem = {
      bridge_id: bridgeId,
      patient_id: patient.patient_id,
      bridge_status: "active",
      health_score: 1.0,
      risk_level: "low",
      created_at: timestamp,
      updated_at: timestamp
    };

    await docClient.send(new PutCommand({
      TableName: "bloodbridge_bridges",
      Item: bridgeItem
    }));

    // Create member items for all matched donors
    const createdMembers = [];
    for (let i = 0; i < matchedDonors.length; i++) {
      const donor = matchedDonors[i];
      const memberId = Math.floor(Math.random() * 100000) + 1;
      const memberItem = {
        bridge_id: bridgeId,
        donor_id: donor.donor_id,
        status: "active",
        joined_at: timestamp,
        id: memberId,
        member_type: "PRIMARY",
        priority_rank: i // Rank 0 to 7 based on distance proximity
      };

      await docClient.send(new PutCommand({
        TableName: "bloodbridge_bridge_members",
        Item: memberItem
      }));
    }

    // Update patient status to "bridged"
    await docClient.send(new UpdateCommand({
      TableName: "bloodbridge_patients",
      Key: { patient_id: patient.patient_id },
      UpdateExpression: "SET #status = :status",
      ExpressionAttributeNames: { "#status": "status" },
      ExpressionAttributeValues: { ":status": "bridged" }
    }));

    // Return the successful response
    res.status(201).json({
      message: `Bridge established successfully with ${matchedDonors.length} donors`,
      bridge: bridgeItem,
      bridge_members: createdMembers,
      donors: matchedDonors.map(donor => ({
        donor_id: donor.donor_id,
        blood_group: donor.blood_group,
        latitude: donor.latitude,
        longitude: donor.longitude,
        distance_km: donor.distance_km
      }))
    });

  } catch (error) {
    console.error("Error matching patient to donor:", error);
    res.status(500).json({ error: "Internal server error", message: error.message });
  }
});

module.exports = router;
