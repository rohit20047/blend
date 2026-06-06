import React, { useState, useEffect, useRef } from 'react'
import { 
  Activity, 
  Building, 
  PlusCircle, 
  RefreshCw, 
  AlertCircle, 
  CheckCircle2, 
  Layers,
  Bell,
  X
} from 'lucide-react'

const BACKEND_URL = 'http://localhost:3000'

function App() {
  const [activeTab, setActiveTab] = useState('dashboard')
  
  // Data lists
  const [patients, setPatients] = useState([])
  const [loading, setLoading] = useState(false)
  
  // Form states
  const [newPatient, setNewPatient] = useState({
    patient_id: '',
    name: '',
    phone_number: '',
    blood_group: 'O Positive',
    latitude: '',
    longitude: '',
    transfusion_frequency_days: 21,
    gender: 'Male',
    status: 'pending' // Initial status is pending
  })
  
  // Notifications state
  const [notifications, setNotifications] = useState([])
  const [showToast, setShowToast] = useState(null)
  
  // Ref to track patient status transition for notifications
  const patientsRef = useRef([])
  const [statusMsg, setStatusMsg] = useState({ type: '', text: '' })

  const showStatus = (type, text) => {
    setStatusMsg({ type, text })
    setTimeout(() => setStatusMsg({ type: '', text: '' }), 6000)
  }

  // Fetch all patient details
  const fetchPatients = async (silent = false) => {
    if (!silent) setLoading(true)
    try {
      const res = await fetch(`${BACKEND_URL}/api/patients`)
      const data = await res.json()
      const fetchedPatients = data.items || []

      // Check status transitions (pending -> bridged) to show alerts
      if (patientsRef.current.length > 0) {
        fetchedPatients.forEach(newPat => {
          const oldPat = patientsRef.current.find(p => p.patient_id === newPat.patient_id);
          // If the status transitioned to bridged, trigger a notification!
          if (oldPat && oldPat.status === 'pending' && newPat.status === 'bridged') {
            triggerHospitalNotification(newPat);
          }
        });
      }
      patientsRef.current = fetchedPatients;
      setPatients(fetchedPatients)
    } catch (err) {
      console.error("Error fetching data:", err)
      if (!silent) {
        showStatus('error', 'Failed to fetch patients database. Make sure backend is active on port 3000.')
      }
    } finally {
      if (!silent) setLoading(false)
    }
  }

  // Trigger hospital matching notification toast
  const triggerHospitalNotification = (patientRecord) => {
    const message = `🎉 Success: Bridge established for Patient ID: ${patientRecord.patient_id} (${patientRecord.blood_group}) with 8 closest compatible donors!`;
    const newNotif = {
      id: Date.now(),
      patient_id: patientRecord.patient_id,
      text: message,
      timestamp: new Date().toLocaleTimeString(),
      read: false
    };
    setNotifications(prev => [newNotif, ...prev]);
    setShowToast(newNotif);
    
    // Play a audio chime via Web Audio API
    try {
      const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, audioCtx.currentTime); // D5
      osc.frequency.setValueAtTime(880, audioCtx.currentTime + 0.15); // A5
      gain.gain.setValueAtTime(0.1, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.4);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.45);
    } catch (e) {
      console.log("Audio not supported or blocked by browser autoplay policy");
    }
  }

  // Polling loop every 4 seconds
  useEffect(() => {
    fetchPatients()
    const interval = setInterval(() => {
      fetchPatients(true)
    }, 4000);
    return () => clearInterval(interval);
  }, [])

  // Handle patient submission
  const handleRegisterPatient = async (e) => {
    e.preventDefault()
    if (!newPatient.patient_id || !newPatient.latitude || !newPatient.longitude) {
      showStatus('error', 'Patient ID, Latitude, and Longitude are required.')
      return
    }

    const payload = {
      ...newPatient,
      patient_id: newPatient.patient_id.startsWith('patient_') 
        ? newPatient.patient_id 
        : `patient_\\x${newPatient.patient_id}`, // Follow existing DB hex prefix structure
      latitude: parseFloat(newPatient.latitude),
      longitude: parseFloat(newPatient.longitude),
      transfusion_frequency_days: parseInt(newPatient.transfusion_frequency_days),
      status: 'pending' // Force initial status to pending
    }

    try {
      setLoading(true)
      const res = await fetch(`${BACKEND_URL}/api/patients`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      })

      if (res.status === 201 || res.ok) {
        showStatus('success', 'Patient profile sent to DynamoDB. Status is PENDING match.')
        // Reset form
        setNewPatient({
          patient_id: '',
          name: '',
          phone_number: '',
          blood_group: 'O Positive',
          latitude: '',
          longitude: '',
          transfusion_frequency_days: 21,
          gender: 'Male',
          status: 'pending'
        })
        fetchPatients()
      } else {
        const errData = await res.json()
        showStatus('error', `Failed to send profile: ${errData.error || res.statusText}`)
      }
    } catch (err) {
      console.error(err)
      showStatus('error', 'Error connecting to backend database.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#070b13] text-slate-100 flex flex-col font-sans selection:bg-indigo-500 selection:text-white">
      
      {/* Floating toast notification */}
      {showToast && (
        <div className="fixed bottom-6 right-6 z-[99] max-w-md bg-[#0d1627] border-2 border-emerald-500 rounded-xl shadow-2xl shadow-emerald-950/20 p-5 animate-slide-in flex flex-col gap-3 backdrop-blur-md">
          <div className="flex items-start justify-between">
            <div className="flex gap-3 text-emerald-400">
              <Bell className="h-6 w-6 shrink-0 animate-bounce" />
              <div>
                <h4 className="font-bold text-white text-sm">Bridge Status Confirmed</h4>
                <p className="text-xs text-slate-300 mt-1">{showToast.text}</p>
              </div>
            </div>
            <button 
              onClick={() => setShowToast(null)}
              className="text-slate-400 hover:text-white transition p-1 hover:bg-slate-800 rounded"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="flex justify-end border-t border-slate-800 pt-2 text-[10px] text-slate-500 font-mono">
            Received at {showToast.timestamp}
          </div>
        </div>
      )}

      {/* Top Header */}
      <header className="border-b border-slate-800 bg-[#0c1220]/80 backdrop-blur-md sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-gradient-to-tr from-indigo-600 to-indigo-800 flex items-center justify-center shadow-lg shadow-indigo-900/20">
              <Building className="h-6 w-6 text-white" />
            </div>
            <div>
              <span className="text-xl font-bold bg-gradient-to-r from-white via-slate-100 to-slate-400 bg-clip-text text-transparent">
                BloodBridge
              </span>
              <span className="text-xs block text-indigo-400 font-medium tracking-wide uppercase">Hospital Operator Dashboard</span>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <button 
              onClick={() => fetchPatients()}
              disabled={loading}
              className="p-2 rounded-lg border border-slate-800 hover:border-slate-700 bg-slate-900/50 hover:bg-slate-900 transition flex items-center gap-2 text-xs disabled:opacity-50 font-medium"
            >
              <RefreshCw className={`h-3.5 w-3.5 text-slate-400 ${loading ? 'animate-spin' : ''}`} />
              Sync DB
            </button>
            <div className="h-2.5 w-2.5 rounded-full bg-indigo-500 shadow-lg shadow-indigo-500/30 animate-pulse"></div>
            <span className="text-xs text-slate-400 font-mono">AWS DynamoDB: Connected</span>
          </div>
        </div>
      </header>

      {/* Sidebar navigation */}
      <div className="max-w-7xl mx-auto px-6 py-8 flex-1 grid grid-cols-1 md:grid-cols-4 gap-8 w-full">
        <aside className="md:col-span-1 space-y-6">
          <div className="rounded-xl border border-slate-800 bg-[#0c1220]/60 p-4 space-y-2 backdrop-blur-sm">
            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest block px-3 mb-2">Hospital Menu</span>
            <button 
              onClick={() => setActiveTab('dashboard')}
              className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium transition flex items-center gap-3 ${
                activeTab === 'dashboard' 
                  ? 'bg-indigo-500/10 text-indigo-400 border border-indigo-500/20' 
                  : 'text-slate-400 hover:bg-slate-900/50 hover:text-white border border-transparent'
              }`}
            >
              <Layers className="h-4 w-4" />
              Submitted Patients
            </button>
            <button 
              onClick={() => setActiveTab('register')}
              className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium transition flex items-center gap-3 ${
                activeTab === 'register' 
                  ? 'bg-indigo-500/10 text-indigo-400 border border-indigo-500/20' 
                  : 'text-slate-400 hover:bg-slate-900/50 hover:text-white border border-transparent'
              }`}
            >
              <PlusCircle className="h-4 w-4" />
              Submit New Patient
            </button>
            <button 
              onClick={() => setActiveTab('notifications')}
              className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium transition flex items-center gap-3 ${
                activeTab === 'notifications' 
                  ? 'bg-indigo-500/10 text-indigo-400 border border-indigo-500/20' 
                  : 'text-slate-400 hover:bg-slate-900/50 hover:text-white border border-transparent'
              }`}
            >
              <Bell className="h-4 w-4" />
              Alerts & Confirms
              {notifications.length > 0 && (
                <span className="ml-auto bg-indigo-600 text-white font-mono text-[10px] px-1.5 py-0.5 rounded-full font-bold">
                  {notifications.length}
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

        {/* Content panel */}
        <main className="md:col-span-3 space-y-8">
          
          {/* Patients Status Dashboard */}
          {activeTab === 'dashboard' && (
            <div className="space-y-8">
              <div className="rounded-xl border border-slate-800 bg-[#0c1220]/40 overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-800 bg-slate-900/30">
                  <h2 className="text-base font-bold text-white">Registered Transfusion Requests</h2>
                  <p className="text-xs text-slate-400 mt-0.5">Track your submitted patients and check if bridges have been established by the coordinator.</p>
                </div>
                
                {patients.length === 0 ? (
                  <div className="p-8 text-center text-slate-500 text-sm">No registered patient requests found in the database.</div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-sm">
                      <thead>
                        <tr className="border-b border-slate-800/80 text-slate-400">
                          <th className="px-6 py-3 font-semibold">Patient ID</th>
                          <th className="px-6 py-3 font-semibold">Contact / Phone</th>
                          <th className="px-6 py-3 font-semibold">Blood Group</th>
                          <th className="px-6 py-3 font-semibold">Proximity GPS</th>
                          <th className="px-6 py-3 font-semibold">Interval</th>
                          <th className="px-6 py-3 font-semibold">Bridge Confirmation Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/50">
                        {patients.map((p) => (
                          <tr key={p.patient_id} className="hover:bg-slate-900/20 transition">
                            <td className="px-6 py-3.5 font-mono text-xs text-indigo-400">
                              <div className="font-semibold text-slate-200">{p.name || 'Unnamed'}</div>
                              <div className="text-[10px] text-slate-500 font-normal">{p.patient_id}</div>
                            </td>
                            <td className="px-6 py-3.5 font-mono text-xs text-slate-300">{p.phone_number || 'N/A'}</td>
                            <td className="px-6 py-3.5 font-semibold text-slate-200">{p.blood_group}</td>
                            <td className="px-6 py-3.5 text-xs text-slate-400 font-mono">{p.latitude?.toFixed(4)}, {p.longitude?.toFixed(4)}</td>
                            <td className="px-6 py-3.5">{p.transfusion_frequency_days} Days</td>
                            <td className="px-6 py-3.5">
                              {p.status === 'pending' ? (
                                <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-rose-500/10 text-rose-400 border border-rose-500/20 animate-pulse">
                                  Waiting for Admin Match
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center gap-1.5 w-max">
                                  <CheckCircle2 className="h-3 w-3" />
                                  Matched & Bridged (8 Donors)
                                </span>
                              )}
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

          {/* Submit Patient request Form */}
          {activeTab === 'register' && (
            <div className="rounded-xl border border-slate-800 bg-[#0c1220]/60 p-8 backdrop-blur-sm space-y-6">
              <div className="border-b border-slate-800 pb-4">
                <h2 className="text-xl font-bold text-white flex items-center gap-3">
                  <PlusCircle className="text-indigo-500 h-6 w-6" />
                  Submit Patient Transfusion Request
                </h2>
                <p className="text-xs text-slate-400 mt-1">Submit patient coordinates and blood group. The profile status will set to PENDING until matched by the coordinator.</p>
              </div>

              <form onSubmit={handleRegisterPatient} className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* Patient ID */}
                  <div>
                    <label className="text-xs text-slate-400 font-medium block mb-2">Patient ID (alphanumeric or hex)</label>
                    <input 
                      type="text"
                      required
                      placeholder="e.g. 509efab or patient_john"
                      value={newPatient.patient_id}
                      onChange={e => setNewPatient({...newPatient, patient_id: e.target.value})}
                      className="w-full bg-slate-950 border border-slate-800 rounded-lg px-4 py-2.5 text-sm text-slate-200 focus:outline-none focus:border-indigo-500 transition"
                    />
                  </div>

                  {/* Patient Name */}
                  <div>
                    <label className="text-xs text-slate-400 font-medium block mb-2">Patient Full Name</label>
                    <input 
                      type="text"
                      placeholder="e.g. Samuel George (Optional)"
                      value={newPatient.name || ''}
                      onChange={e => setNewPatient({...newPatient, name: e.target.value})}
                      className="w-full bg-slate-950 border border-slate-800 rounded-lg px-4 py-2.5 text-sm text-slate-200 focus:outline-none focus:border-indigo-500 transition"
                    />
                  </div>

                  {/* Phone Number */}
                  <div>
                    <label className="text-xs text-slate-400 font-medium block mb-2">Phone Number</label>
                    <input 
                      type="tel"
                      required
                      placeholder="e.g. +91 98765 43210"
                      value={newPatient.phone_number || ''}
                      onChange={e => setNewPatient({...newPatient, phone_number: e.target.value})}
                      className="w-full bg-slate-950 border border-slate-800 rounded-lg px-4 py-2.5 text-sm text-slate-200 focus:outline-none focus:border-indigo-500 transition"
                    />
                  </div>

                  {/* Blood Group */}
                  <div>
                    <label className="text-xs text-slate-400 font-medium block mb-2">Blood Group</label>
                    <select 
                      value={newPatient.blood_group}
                      onChange={e => setNewPatient({...newPatient, blood_group: e.target.value})}
                      className="w-full bg-slate-950 border border-slate-800 rounded-lg px-4 py-2.5 text-sm text-slate-200 focus:outline-none focus:border-indigo-500 transition"
                    >
                      <option>O Positive</option>
                      <option>O Negative</option>
                      <option>A Positive</option>
                      <option>A Negative</option>
                      <option>B Positive</option>
                      <option>B Negative</option>
                      <option>AB Positive</option>
                      <option>AB Negative</option>
                    </select>
                  </div>

                  {/* Transfusion interval */}
                  <div>
                    <label className="text-xs text-slate-400 font-medium block mb-2">Transfusion Frequency (Days)</label>
                    <input 
                      type="number"
                      required
                      min="1"
                      max="100"
                      value={newPatient.transfusion_frequency_days}
                      onChange={e => setNewPatient({...newPatient, transfusion_frequency_days: e.target.value})}
                      className="w-full bg-slate-950 border border-slate-800 rounded-lg px-4 py-2.5 text-sm text-slate-200 focus:outline-none focus:border-indigo-500 transition"
                    />
                  </div>

                  {/* Latitude */}
                  <div>
                    <label className="text-xs text-slate-400 font-medium block mb-2">Latitude GPS Coordinate</label>
                    <input 
                      type="number"
                      step="any"
                      required
                      placeholder="e.g. 17.4399"
                      value={newPatient.latitude}
                      onChange={e => setNewPatient({...newPatient, latitude: e.target.value})}
                      className="w-full bg-slate-950 border border-slate-800 rounded-lg px-4 py-2.5 text-sm text-slate-200 focus:outline-none focus:border-indigo-500 transition font-mono"
                    />
                  </div>

                  {/* Longitude */}
                  <div>
                    <label className="text-xs text-slate-400 font-medium block mb-2">Longitude GPS Coordinate</label>
                    <input 
                      type="number"
                      step="any"
                      required
                      placeholder="e.g. 78.4983"
                      value={newPatient.longitude}
                      onChange={e => setNewPatient({...newPatient, longitude: e.target.value})}
                      className="w-full bg-slate-950 border border-slate-800 rounded-lg px-4 py-2.5 text-sm text-slate-200 focus:outline-none focus:border-indigo-500 transition font-mono"
                    />
                  </div>
                </div>

                <div className="pt-4 flex justify-end">
                  <button 
                    type="submit"
                    disabled={loading}
                    className="bg-indigo-600 hover:bg-indigo-500 text-white font-medium text-sm px-6 py-2.5 rounded-lg transition shadow-lg shadow-indigo-900/25 flex items-center gap-2 disabled:opacity-50"
                  >
                    Submit Request
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* Alerts & Notifications Tab */}
          {activeTab === 'notifications' && (
            <div className="rounded-xl border border-slate-800 bg-[#0c1220]/60 p-8 backdrop-blur-sm space-y-6">
              <div className="border-b border-slate-800 pb-4 flex items-center justify-between">
                <div>
                  <h2 className="text-xl font-bold text-white flex items-center gap-3">
                    <Bell className="text-indigo-500 h-6 w-6" />
                    Match Confirmation Notifications
                  </h2>
                  <p className="text-xs text-slate-400 mt-1">Notification feed of successfully confirmed transfusion bridges.</p>
                </div>
                {notifications.length > 0 && (
                  <button 
                    onClick={() => setNotifications([])}
                    className="text-xs text-slate-500 hover:text-slate-300 transition"
                  >
                    Clear Feed
                  </button>
                )}
              </div>

              {notifications.length === 0 ? (
                <div className="p-12 text-center text-slate-500 text-sm">
                  🔔 No bridge confirmations received yet. Once the coordinator establishes the match, you will get an alert.
                </div>
              ) : (
                <ul className="space-y-4">
                  {notifications.map(notif => (
                    <li key={notif.id} className="bg-slate-950 border border-emerald-900/40 rounded-xl p-4 flex gap-3 items-start animate-fade-in">
                      <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0 mt-0.5" />
                      <div className="flex-1 space-y-1">
                        <p className="text-xs text-slate-200 font-semibold">{notif.text}</p>
                        <span className="text-[10px] text-slate-500 block font-mono">Confirmed at {notif.timestamp}</span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

        </main>
      </div>

      {/* Footer */}
      <footer className="border-t border-slate-800 bg-[#0c1220]/40 py-6 mt-12">
        <div className="max-w-7xl mx-auto px-6 flex flex-col md:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <span>&copy; 2026 BloodBridge Hospital Portal coordination.</span>
          <div className="flex gap-6">
            <span className="hover:text-slate-400 transition cursor-pointer">Support</span>
            <span className="hover:text-slate-400 transition cursor-pointer font-mono">v1.0.0</span>
          </div>
        </div>
      </footer>
    </div>
  )
}

export default App
