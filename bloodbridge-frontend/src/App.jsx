import React, { useState, useEffect } from 'react'
import { 
  Activity, 
  Heart, 
  Search, 
  Navigation, 
  UserCheck, 
  RefreshCw, 
  AlertCircle, 
  CheckCircle2, 
  Users, 
  Layers,
  Check
} from 'lucide-react'

const BACKEND_URL = 'http://localhost:3000'

function App() {
  const [activeTab, setActiveTab] = useState('dashboard')
  
  // Data lists
  const [patients, setPatients] = useState([])
  const [donors, setDonors] = useState([])
  const [bridges, setBridges] = useState([])
  const [bridgeMembers, setBridgeMembers] = useState([])
  
  // Matching panel states
  const [selectedPatientId, setSelectedPatientId] = useState('')
  const [previewDonors, setPreviewDonors] = useState(null)
  const [isPreviewing, setIsPreviewing] = useState(false)
  const [isConfirming, setIsConfirming] = useState(false)
  const [matchingResult, setMatchingResult] = useState(null)
  
  // Feedback states
  const [loading, setLoading] = useState(false)
  const [statusMsg, setStatusMsg] = useState({ type: '', text: '' })

  const showStatus = (type, text) => {
    setStatusMsg({ type, text })
    setTimeout(() => setStatusMsg({ type: '', text: '' }), 6000)
  }

  // Fetch all database state for dashboard
  const fetchAllData = async (silent = false) => {
    if (!silent) setLoading(true)
    try {
      // Fetch Patients
      const resPatients = await fetch(`${BACKEND_URL}/api/patients`)
      const dataPatients = await resPatients.json()
      setPatients(dataPatients.items || [])

      // Fetch Donors
      const resDonors = await fetch(`${BACKEND_URL}/api/donors`)
      const dataDonors = await resDonors.json()
      setDonors(dataDonors.items || [])

      // Fetch Bridges
      const resBridges = await fetch(`${BACKEND_URL}/api/bridges`)
      const dataBridges = await resBridges.json()
      setBridges(dataBridges.items || [])

      // Fetch Bridge Members
      const resMembers = await fetch(`${BACKEND_URL}/api/bridge-members`)
      const dataMembers = await resMembers.json()
      setBridgeMembers(dataMembers.items || [])
    } catch (err) {
      console.error("Error fetching data:", err)
      if (!silent) {
        showStatus('error', 'Failed to fetch database records. Make sure the backend server is running on port 3000.')
      }
    } finally {
      if (!silent) setLoading(false)
    }
  }

  useEffect(() => {
    fetchAllData()
    // Poll every 5 seconds silently to check for new registrations
    const interval = setInterval(() => {
      fetchAllData(true)
    }, 5000)
    return () => clearInterval(interval)
  }, [])

  // Calculate matching donors without saving (Preview / Dry Run)
  const handlePreviewMatch = async () => {
    if (!selectedPatientId) {
      showStatus('error', 'Please select a patient to match.')
      return
    }

    setIsPreviewing(true)
    setPreviewDonors(null)
    setMatchingResult(null)

    try {
      const patient = patients.find(p => p.patient_id === selectedPatientId)
      if (!patient) {
        showStatus('error', 'Selected patient data not found.')
        setIsPreviewing(false)
        return
      }

      // Query busy donor IDs
      const assignedDonorIds = new Set(bridgeMembers.map(m => m.donor_id))

      // Filter and score donors by exact blood group and coordinates
      const eligibleDonors = donors.filter(donor => {
        const isActive = donor.active_status === "Active";
        const isNotAssigned = !assignedDonorIds.has(donor.donor_id);
        const isExactBloodMatch = donor.blood_group === patient.blood_group;
        return isActive && isNotAssigned && isExactBloodMatch;
      });

      if (eligibleDonors.length === 0) {
        showStatus('error', 'No active, unassigned donors found with matching blood group.')
        setIsPreviewing(false)
        return
      }

      // Compute distances
      const calculated = eligibleDonors.map(donor => {
        const lat1 = patient.latitude;
        const lon1 = patient.longitude;
        const lat2 = donor.latitude;
        const lon2 = donor.longitude;
        const R = 6371; 
        const dLat = (lat2 - lat1) * Math.PI / 180;
        const dLon = (lon2 - lon1) * Math.PI / 180;
        const a = 
          Math.sin(dLat / 2) * Math.sin(dLat / 2) +
          Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * 
          Math.sin(dLon / 2) * Math.sin(dLon / 2);
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        const dist = R * c;
        return { ...donor, distance_km: dist };
      });

      calculated.sort((a, b) => a.distance_km - b.distance_km);
      
      await new Promise(r => setTimeout(r, 1200))
      
      setPreviewDonors(calculated.slice(0, 8))
      showStatus('success', `Found ${Math.min(8, calculated.length)} eligible donors! Please review and click Confirm.`)

    } catch (err) {
      console.error(err)
      showStatus('error', 'Error calculating preview matches.')
    } finally {
      setIsPreviewing(false)
    }
  }

  // Confirm match and write records to DB
  const handleConfirmMatch = async () => {
    setIsConfirming(true)

    try {
      const res = await fetch(`${BACKEND_URL}/api/patient-matching/match`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ patient_id: selectedPatientId })
      })

      const result = await res.json()

      if (res.status === 201) {
        setMatchingResult({ success: true, ...result })
        showStatus('success', 'Bridge successfully established and patient status marked BRIDGED!')
        setPreviewDonors(null)
        fetchAllData()
      } else {
        showStatus('error', result.error || 'Failed to establish match')
      }
    } catch (err) {
      console.error(err)
      showStatus('error', 'Error connecting to database to write bridge.')
    } finally {
      setIsConfirming(false)
    }
  }

  const pendingPatients = patients.filter(p => p.status === 'pending')

  return (
    <div className="min-h-screen bg-[#070b13] text-slate-100 flex flex-col font-sans selection:bg-rose-500 selection:text-white">
      {/* Top Header */}
      <header className="border-b border-slate-800 bg-[#0c1220]/80 backdrop-blur-md sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-gradient-to-tr from-rose-600 to-indigo-600 flex items-center justify-center shadow-lg shadow-rose-900/20">
              <Activity className="h-6 w-6 text-white animate-pulse" />
            </div>
            <div>
              <span className="text-xl font-bold bg-gradient-to-r from-white via-slate-100 to-slate-400 bg-clip-text text-transparent">
                BloodBridge
              </span>
              <span className="text-xs block text-rose-500 font-medium tracking-wide uppercase">Coordinator Admin Panel</span>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <button 
              onClick={() => fetchAllData()}
              disabled={loading}
              className="p-2 rounded-lg border border-slate-800 hover:border-slate-700 bg-slate-900/50 hover:bg-slate-900 transition flex items-center gap-2 text-xs disabled:opacity-50 font-medium"
            >
              <RefreshCw className={`h-3.5 w-3.5 text-slate-400 ${loading ? 'animate-spin' : ''}`} />
              Sync DB
            </button>
            <div className="h-2.5 w-2.5 rounded-full bg-emerald-500 shadow-lg shadow-emerald-500/30 animate-pulse"></div>
            <span className="text-xs text-slate-400 font-mono">DynamoDB: Connected</span>
          </div>
        </div>
      </header>

      {/* Main layout */}
      <div className="max-w-7xl mx-auto px-6 py-8 flex-1 grid grid-cols-1 md:grid-cols-4 gap-8 w-full">
        {/* Sidebar Nav */}
        <aside className="md:col-span-1 space-y-6">
          <div className="rounded-xl border border-slate-800 bg-[#0c1220]/60 p-4 space-y-2 backdrop-blur-sm">
            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest block px-3 mb-2">Coordinator Menu</span>
            <button 
              onClick={() => setActiveTab('dashboard')}
              className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium transition flex items-center gap-3 ${
                activeTab === 'dashboard' 
                  ? 'bg-rose-500/10 text-rose-400 border border-rose-500/20' 
                  : 'text-slate-400 hover:bg-slate-900/50 hover:text-white border border-transparent'
              }`}
            >
              <Layers className="h-4 w-4" />
              Overview Dashboard
            </button>
            <button 
              onClick={() => setActiveTab('matching')}
              className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium transition flex items-center gap-3 ${
                activeTab === 'matching' 
                  ? 'bg-rose-500/10 text-rose-400 border border-rose-500/20' 
                  : 'text-slate-400 hover:bg-slate-900/50 hover:text-white border border-transparent'
              }`}
            >
              <UserCheck className="h-4 w-4" />
              Review & Match
              {pendingPatients.length > 0 && (
                <span className="ml-auto bg-rose-600 text-white font-mono text-[10px] px-1.5 py-0.5 rounded-full font-bold">
                  {pendingPatients.length}
                </span>
              )}
            </button>
          </div>

          {statusMsg.text && (
            <div className={`p-4 rounded-xl border text-sm flex gap-3 backdrop-blur-sm animate-fade-in ${
              statusMsg.type === 'success' 
                ? 'bg-emerald-950/30 border-emerald-800 text-emerald-400' 
                : 'bg-rose-950/30 border-rose-950 text-rose-400'
            }`}>
              {statusMsg.type === 'success' ? <CheckCircle2 className="h-5 w-5 shrink-0" /> : <AlertCircle className="h-5 w-5 shrink-0" />}
              <span>{statusMsg.text}</span>
            </div>
          )}
        </aside>

        {/* Content Panel */}
        <main className="md:col-span-3 space-y-8">
          {/* Dashboard Tab */}
          {activeTab === 'dashboard' && (
            <div className="space-y-8">
              {/* Counts */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="rounded-xl border border-slate-800 bg-[#0c1220]/60 p-6 flex items-center justify-between backdrop-blur-sm">
                  <div>
                    <span className="text-slate-400 text-sm block font-medium">Pending Match Requests</span>
                    <span className="text-3xl font-extrabold text-rose-400 mt-1 block">{pendingPatients.length}</span>
                  </div>
                  <div className="h-12 w-12 rounded-lg bg-rose-500/10 flex items-center justify-center border border-rose-500/20">
                    <AlertCircle className="h-6 w-6 text-rose-400" />
                  </div>
                </div>

                <div className="rounded-xl border border-slate-800 bg-[#0c1220]/60 p-6 flex items-center justify-between backdrop-blur-sm">
                  <div>
                    <span className="text-slate-400 text-sm block font-medium">Active Rotation Donors</span>
                    <span className="text-3xl font-extrabold text-indigo-400 mt-1 block">{donors.filter(d => d.active_status === 'Active').length}</span>
                  </div>
                  <div className="h-12 w-12 rounded-lg bg-indigo-500/10 flex items-center justify-center border border-indigo-500/20">
                    <Heart className="h-6 w-6 text-indigo-400" />
                  </div>
                </div>

                <div className="rounded-xl border border-slate-800 bg-[#0c1220]/60 p-6 flex items-center justify-between backdrop-blur-sm">
                  <div>
                    <span className="text-slate-400 text-sm block font-medium">Established Bridges</span>
                    <span className="text-3xl font-extrabold text-emerald-400 mt-1 block">{bridges.length}</span>
                  </div>
                  <div className="h-12 w-12 rounded-lg bg-emerald-500/10 flex items-center justify-center border border-emerald-500/20">
                    <CheckCircle2 className="h-6 w-6 text-emerald-400" />
                  </div>
                </div>
              </div>

              {/* Patients List */}
              <div className="rounded-xl border border-slate-800 bg-[#0c1220]/40 overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-800 bg-slate-900/30 flex justify-between items-center">
                  <h2 className="text-base font-bold text-white">DynamoDB Patients Status</h2>
                  <span className="text-[10px] bg-slate-800 text-slate-400 px-2 py-0.5 rounded font-mono">bloodbridge_patients</span>
                </div>
                {patients.length === 0 ? (
                  <div className="p-8 text-center text-slate-500 text-sm">No records in patient database.</div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-sm">
                      <thead>
                        <tr className="border-b border-slate-800/80 text-slate-400">
                          <th className="px-6 py-3 font-semibold">Patient ID</th>
                          <th className="px-6 py-3 font-semibold">Contact / Phone</th>
                          <th className="px-6 py-3 font-semibold">Blood Group</th>
                          <th className="px-6 py-3 font-semibold">Coordinates</th>
                          <th className="px-6 py-3 font-semibold">Interval</th>
                          <th className="px-6 py-3 font-semibold">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/50">
                        {patients.map((p) => (
                          <tr key={p.patient_id} className="hover:bg-slate-900/20 transition">
                            <td className="px-6 py-3.5 font-mono text-xs text-indigo-400">
                              <div className="font-semibold text-slate-200">{p.name || 'Unnamed'}</div>
                              <div className="text-[10px] text-slate-500 font-normal">{p.patient_id}</div>
                            </td>
                            <td className="px-6 py-3.5 font-mono text-xs text-slate-300">
                              {p.phone_number ? (
                                <a href={`tel:${p.phone_number}`} className="text-indigo-400 hover:underline flex items-center gap-1">
                                  {p.phone_number}
                                </a>
                              ) : (
                                <span className="text-slate-500">N/A</span>
                              )}
                            </td>
                            <td className="px-6 py-3.5 font-semibold text-slate-200">{p.blood_group}</td>
                            <td className="px-6 py-3.5 text-xs text-slate-400 font-mono">{p.latitude?.toFixed(4)}, {p.longitude?.toFixed(4)}</td>
                            <td className="px-6 py-3.5">{p.transfusion_frequency_days} Days</td>
                            <td className="px-6 py-3.5">
                              <span className={`px-2 py-0.5 rounded-full text-xs font-semibold border ${
                                p.status === 'pending' 
                                  ? 'bg-rose-500/10 text-rose-400 border-rose-500/20 animate-pulse' 
                                  : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                              }`}>
                                {p.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Match Tab */}
          {activeTab === 'matching' && (
            <div className="space-y-8">
              {/* Select Pending Patient Form */}
              <div className="rounded-xl border border-slate-800 bg-[#0c1220]/60 p-8 backdrop-blur-sm space-y-6">
                <div className="border-b border-slate-800 pb-4">
                  <h2 className="text-xl font-bold text-white flex items-center gap-3">
                    <UserCheck className="text-rose-500 h-6 w-6" />
                    Admin Approval & Match Console
                  </h2>
                  <p className="text-xs text-slate-400 mt-1">Select a pending request sent by the hospital to preview closest donors and confirm the bridge creation.</p>
                </div>

                <div className="space-y-4">
                  <div>
                    <label className="text-xs text-slate-400 font-medium block mb-2">Pending Patient Approvals</label>
                    {pendingPatients.length === 0 ? (
                      <div className="bg-slate-950 border border-slate-800 rounded-lg p-4 text-center text-sm text-slate-500">
                        🎉 No pending match requests from hospitals! All patients are bridged.
                      </div>
                    ) : (
                      <div className="flex gap-4">
                        <select 
                          value={selectedPatientId}
                          onChange={e => {
                            setSelectedPatientId(e.target.value)
                            setPreviewDonors(null)
                            setMatchingResult(null)
                          }}
                          className="flex-1 bg-slate-950 border border-slate-800 rounded-lg px-4 py-2.5 text-sm text-slate-200 focus:outline-none focus:border-rose-500 transition font-mono"
                        >
                          <option value="">-- Choose a Pending Patient --</option>
                          {pendingPatients.map(p => (
                            <option key={p.patient_id} value={p.patient_id}>
                              {p.name ? `${p.name} (${p.patient_id})` : p.patient_id} ({p.blood_group})
                            </option>
                          ))}
                        </select>

                        <button 
                          onClick={handlePreviewMatch}
                          disabled={isPreviewing || !selectedPatientId}
                          className="bg-rose-600 hover:bg-rose-500 text-white font-medium text-sm px-6 py-2.5 rounded-lg transition shadow-lg shadow-rose-900/20 flex items-center gap-2 disabled:opacity-50 shrink-0"
                        >
                          {isPreviewing ? (
                            <>
                              <RefreshCw className="h-4 w-4 animate-spin" />
                              Scanning...
                            </>
                          ) : (
                            <>
                              <Search className="h-4 w-4" />
                              Scan & Review Match
                            </>
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                  
                  {selectedPatientId && (() => {
                    const selectedPat = patients.find(p => p.patient_id === selectedPatientId);
                    if (!selectedPat) return null;
                    return (
                      <div className="mt-4 p-4 rounded-lg bg-slate-900/50 border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4 animate-fade-in">
                        <div className="space-y-1">
                          <span className="text-[10px] uppercase tracking-wider text-rose-400 font-bold">Patient Details (Call to Confirm)</span>
                          <h4 className="text-sm font-semibold text-white">
                            {selectedPat.name || 'Unnamed Patient'} <span className="text-xs font-mono text-indigo-400">({selectedPat.patient_id})</span>
                          </h4>
                          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-300">
                            <div>
                              <span className="text-slate-500">Blood Group:</span> <strong className="text-rose-400">{selectedPat.blood_group}</strong>
                            </div>
                            <div>
                              <span className="text-slate-500">GPS:</span> <span className="font-mono">{selectedPat.latitude?.toFixed(4)}, {selectedPat.longitude?.toFixed(4)}</span>
                            </div>
                            <div>
                              <span className="text-slate-500">Interval:</span> <span>{selectedPat.transfusion_frequency_days} Days</span>
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          {selectedPat.phone_number ? (
                            <a 
                              href={`tel:${selectedPat.phone_number}`}
                              className="bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-400 border border-emerald-500/30 hover:border-emerald-500/50 px-4 py-2 rounded-lg text-xs font-bold transition flex items-center gap-1.5 shadow-sm"
                            >
                              📞 Call: {selectedPat.phone_number}
                            </a>
                          ) : (
                            <span className="text-xs text-amber-400 bg-amber-500/10 border border-amber-500/20 px-3 py-1.5 rounded-lg">
                              No Phone Number Registered
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </div>

              {/* Scanning Loader */}
              {isPreviewing && (
                <div className="rounded-xl border border-slate-800 bg-slate-950 p-12 text-center flex flex-col items-center justify-center space-y-4 relative overflow-hidden">
                  <div className="absolute inset-0 bg-[linear-gradient(to_right,#0c1220_1px,transparent_1px),linear-gradient(to_bottom,#0c1220_1px,transparent_1px)] bg-[size:4rem_4rem] opacity-30"></div>
                  <div className="h-16 w-16 rounded-full border-2 border-dashed border-rose-500 flex items-center justify-center animate-spin">
                    <Navigation className="h-6 w-6 text-rose-500" />
                  </div>
                  <span className="text-sm font-bold text-white">Searching for top 8 nearest compatible donors...</span>
                </div>
              )}

              {/* Match Preview */}
              {previewDonors && (
                <div className="rounded-xl border border-slate-800 bg-[#0c1220]/60 overflow-hidden backdrop-blur-sm animate-fade-in p-8 space-y-6">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-4">
                    <div>
                      <h3 className="text-base font-bold text-white">Review Match Compatibility</h3>
                      <span className="text-xs text-indigo-400">Calculated proximity distances based on GPS coordinates</span>
                    </div>
                    <button 
                      onClick={handleConfirmMatch}
                      disabled={isConfirming}
                      className="bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs px-5 py-2.5 rounded-lg transition flex items-center gap-2 shadow-lg shadow-emerald-900/25 disabled:opacity-50"
                    >
                      {isConfirming ? (
                        <>
                          <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                          Establishing...
                        </>
                      ) : (
                        <>
                          <Check className="h-3.5 w-3.5" />
                          Confirm Match & Create Bridge
                        </>
                      )}
                    </button>
                  </div>

                  {/* Preview Table */}
                  <div className="bg-slate-950 border border-slate-800 rounded-xl overflow-hidden">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-slate-800 text-slate-400 bg-slate-900/30">
                          <th className="px-4 py-3 font-semibold">Priority</th>
                          <th className="px-4 py-3 font-semibold">Donor ID</th>
                          <th className="px-4 py-3 font-semibold">GPS Coordinates</th>
                          <th className="px-4 py-3 font-semibold">Distance</th>
                          <th className="px-4 py-3 font-semibold">Blood Match</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/40">
                        {previewDonors.map((donor, idx) => (
                          <tr key={donor.donor_id} className="hover:bg-slate-900/10">
                            <td className="px-4 py-3.5">
                              <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                idx === 0 ? 'bg-rose-500/10 text-rose-400 border border-rose-500/20' : 'bg-slate-800 text-slate-400'
                              }`}>
                                Rank {idx + 1}
                              </span>
                            </td>
                            <td className="px-4 py-3.5 font-mono text-slate-300 max-w-[200px] truncate" title={donor.donor_id}>
                              {donor.donor_id}
                            </td>
                            <td className="px-4 py-3.5 font-mono text-slate-400 text-[11px]">
                              {donor.latitude?.toFixed(4)}, {donor.longitude?.toFixed(4)}
                            </td>
                            <td className="px-4 py-3.5 font-mono text-indigo-400 font-extrabold text-sm">
                              {donor.distance_km?.toFixed(2)} km
                            </td>
                            <td className="px-4 py-3.5 text-rose-400 font-semibold">{donor.blood_group}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Match Results */}
              {matchingResult && (
                <div className="rounded-xl border border-emerald-900 bg-[#0c1220]/60 overflow-hidden backdrop-blur-sm animate-fade-in">
                  <div className="bg-emerald-950/20 border-b border-emerald-900/50 px-6 py-4 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <CheckCircle2 className="h-6 w-6 text-emerald-400" />
                      <div>
                        <h3 className="text-base font-bold text-white">Bridge Confirmed & Active</h3>
                        <span className="text-[10px] text-emerald-400 font-mono tracking-wider uppercase block font-medium">Bridges records established successfully</span>
                      </div>
                    </div>
                  </div>

                  <div className="p-8 grid grid-cols-1 md:grid-cols-3 gap-8">
                    <div>
                      <span className="text-slate-500 text-xs block mb-1">Bridge ID</span>
                      <span className="font-mono text-xs text-indigo-400 block truncate" title={matchingResult.bridge?.bridge_id}>
                        {matchingResult.bridge?.bridge_id}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 text-xs block mb-1">Status</span>
                      <span className="px-2 py-0.5 rounded text-[10px] uppercase font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                        {matchingResult.bridge?.bridge_status}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 text-xs block mb-1">Assigned Rotational Pool</span>
                      <span className="text-sm font-extrabold text-rose-400 font-mono">
                        {matchingResult.donors?.length} Donors
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </main>
      </div>

      {/* Footer */}
      <footer className="border-t border-slate-800 bg-[#0c1220]/40 py-6 mt-12">
        <div className="max-w-7xl mx-auto px-6 flex flex-col md:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <span>&copy; 2026 BloodBridge Thalassemia Rotational Matching Console.</span>
          <div className="flex gap-6">
            <span className="hover:text-slate-400 transition cursor-pointer">Security Panel</span>
            <span className="hover:text-slate-400 transition cursor-pointer font-mono">Build v1.2.0</span>
          </div>
        </div>
      </footer>
    </div>
  )
}

export default App
