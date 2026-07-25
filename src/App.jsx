import React, { useRef, useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";

// Paste your deployed Google web app URL here
const SHEET_URL = "https://script.google.com/macros/s/AKfycbx0FPdPxXSSVckaZdf8SQc2AgCf7wz5SMza2HUO81lr67M12WTZsBcFpPbLNvtbW8uI/exec";

export default function RuetixDynamicStore() {
  const [currentView, setCurrentView] = useState("store"); // store, about, admin
  const [products, setProducts] = useState([]);
  const [loadingInventory, setLoadingInventory] = useState(true);
  
  const [cart, setCart] = useState([]);
  const [showCheckout, setShowCheckout] = useState(false);
  const [showCartDrawer, setShowCartDrawer] = useState(false);
  const [loading, setLoading] = useState(false);
  const [thankYouVisible, setThankYouVisible] = useState(false);
  
  const [trackingPhone, setTrackingPhone] = useState("");
  const [trackedStatus, setTrackedStatus] = useState(null);
  const [trackingLoading, setTrackingLoading] = useState(false);

  // Customer Checkout parameters
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [txnId, setTxnId] = useState("");
  const [logistics, setLogistics] = useState("RUET Campus Pickup");

  // Administrative Control Suite States
  const [isAdminAuthenticated, setIsAdminAuthenticated] = useState(false);
  const [adminPasscode, setAdminPasscode] = useState("");
  const [newProdId, setNewProdId] = useState("");
  const [newProdName, setNewProdName] = useState("");
  const [newProdCat, setNewProdCat] = useState("Processing Units");
  const [newProdPrice, setNewProdPrice] = useState("");
  const [newProdStock, setNewProdStock] = useState("");
  const [newProdImg, setNewProdImg] = useState("");

  useEffect(() => {
    fetchInventory();
  }, []);

  const fetchInventory = async () => {
    setLoadingInventory(true);
    try {
      const res = await fetch(`${SHEET_URL}?action=getInventory`);
      const data = await res.json();
      setProducts(data);
    } catch (err) {
      console.error("Critical Cloud Sync Interrupted:", err);
    } finally {
      setLoadingInventory(false);
    }
  };

  const categoriesMap = products.reduce((acc, product) => {
    if (!acc[product.category]) acc[product.category] = [];
    acc[product.category].push(product);
    return acc;
  }, {});

  const addToCart = (product) => {
    if (product.qtyLeft <= 0) return;
    setCart((prev) => {
      const existing = prev.find((p) => p.id === product.id);
      if (existing) {
        if (existing.qty >= product.qtyLeft) {
          alert(`Cannot exceed active cloud stock inventory boundary limit of ${product.qtyLeft} units.`);
          return prev;
        }
        return prev.map((p) => (p.id === product.id ? { ...p, qty: p.qty + 1 } : p));
      }
      return [...prev, { id: product.id, name: product.name, price: product.price, qty: 1, maxStock: product.qtyLeft }];
    });
  };

  const changeQty = (id, delta) => {
    setCart((prev) =>
      prev.flatMap((p) => {
        if (p.id !== id) return p;
        const newQty = p.qty + delta;
        if (newQty > p.maxStock) {
          alert(`Cannot exceed cloud stock limit of ${p.maxStock} units.`);
          return p;
        }
        if (newQty <= 0) return [];
        return [{ ...p, qty: newQty }];
      })
    );
  };

  const subtotal = cart.reduce((a, b) => a + b.price * b.qty, 0);
  const totalAmount = subtotal; // Promotional adjustment: Cashout fee calculation is completely bypassed here!

  const handleTrackOrder = async (e) => {
    e.preventDefault();
    if (!trackingPhone.trim()) return;
    setTrackingLoading(true);
    setTrackedStatus(null);
    try {
      const res = await fetch(`${SHEET_URL}?phone=${encodeURIComponent(trackingPhone.trim())}`);
      const data = await res.json();
      setTrackedStatus(data.status === "success" ? data : { status: "not_found" });
    } catch (err) {
      alert("Verification connection interrupted.");
    } finally {
      setTrackingLoading(false);
    }
  };

  const handlePlaceOrder = async (e) => {
    e.preventDefault();
    if (!name.trim() || !phone.trim() || !whatsapp.trim()) return alert("Fill in required contact items.");
    if (logistics === "bKash/Nagad Merchant Pay" && !txnId.trim()) return alert("Transaction reference parameter missing.");

    const payload = {
      action: "placeOrder",
      Timestamp: new Date().toLocaleString("en-US", { timeZone: "Asia/Dhaka" }),
      Name: name.trim(),
      Phone: phone.trim(),
      WhatsApp: whatsapp.trim(),
      Method: logistics,
      TxnID: logistics === "RUET Campus Pickup" ? "COD" : txnId.trim(),
      TotalAmount: totalAmount,
      items: cart,
    };

    setLoading(true);
    try {
      await fetch(SHEET_URL, {
        method: "POST",
        mode: "no-cors",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      setCart([]); setName(""); setPhone(""); setWhatsapp(""); setTxnId("");
      setShowCheckout(false);
      setThankYouVisible(true);
      fetchInventory();
      setTimeout(() => setThankYouVisible(false), 5000);
    } catch (err) {
      alert("Transmission failure.");
    } finally {
      setLoading(false);
    }
  };

  const handleAdminLogin = async () => {
    if (!adminPasscode.trim()) return alert("Please enter a passcode configuration sequence.");
    setLoading(true);
    try {
      const res = await fetch(`${SHEET_URL}?action=verifyAdmin&passcode=${encodeURIComponent(adminPasscode.trim())}`);
      const data = await res.json();
      if (data.status === "authorized") {
        setIsAdminAuthenticated(true);
      } else {
        alert("Security handshake verification failed: Invalid system key.");
      }
    } catch (err) {
      alert("Security gateway handshake connection error.");
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateStock = async (id, newQty) => {
    try {
      await fetch(SHEET_URL, {
        method: "POST",
        mode: "no-cors",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "adminUpdateStock", passcode: adminPasscode.trim(), id, newQty }),
      });
      setProducts(prev => prev.map(p => p.id === id ? { ...p, qtyLeft: parseInt(newQty, 10) } : p));
    } catch (err) {
      alert("Stock matrix write update failure.");
    }
  };

  const handleAddProduct = async (e) => {
    e.preventDefault();
    if (!newProdId || !newProdName || !newProdPrice || !newProdStock) return alert("Fill out all parameters.");
    
    const payload = {
      action: "adminAddProduct",
      passcode: adminPasscode.trim(),
      id: newProdId.trim(),
      name: newProdName.trim(),
      category: newProdCat,
      price: Number(newProdPrice),
      qtyLeft: Number(newProdStock),
      img: newProdImg.trim() || "https://images.unsplash.com/photo-1518770660439-4636190af475?w=400"
    };

    setLoading(true);
    try {
      await fetch(SHEET_URL, {
        method: "POST",
        mode: "no-cors",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      setNewProdId(""); setNewProdName(""); setNewProdPrice(""); setNewProdStock(""); setNewProdImg("");
      await fetchInventory();
      alert("Component securely forged into cloud sheet database catalog matrix!");
    } catch (err) {
      alert("Cloud inclusion write error.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0B132B] text-slate-100 antialiased pb-24 font-sans">
      {/* HIGHLY RESPONSIVE HEADER CONTAINER */}
      <header className="sticky top-0 z-40 bg-[#0B132B]/95 backdrop-blur-md border-b border-cyan-500/20 shadow-lg">
        <div className="max-w-7xl mx-auto px-4 py-3 md:py-0 md:h-20 flex flex-col md:flex-row justify-between items-center gap-4 md:gap-0">
          
          {/* LOGO & BRAND TEXT WRAPPER */}
          <div className="flex gap-3 items-center cursor-pointer w-full md:w-auto justify-between md:justify-start" onClick={() => setCurrentView("store")}>
            <div className="flex items-center gap-2.5">
              {/* Responsive Logo Placement */}
              <img 
                src="/logo.png" 
                alt="Logo" 
                className="w-8 h-8 md:w-10 md:h-10 object-contain rounded-lg"
                onError={(e) => { e.target.style.display = 'none'; }} // Falls back gracefully if image not found yet
              />
              <div>
                <h1 className="text-lg md:text-xl font-black tracking-wider text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 to-indigo-400">
                  jontropati.shop
                </h1>
                <p className="text-[9px] md:text-[10px] font-mono tracking-widest text-cyan-400/70">DYNAMIC CLOUD ECOSYSTEM</p>
              </div>
            </div>

            {/* Mobile Cart Button inside Header Row */}
            <button onClick={() => setShowCartDrawer(true)} className="relative p-2.5 rounded-xl bg-[#1C2541] border border-cyan-500/20 text-base md:hidden">
              🛒 {cart.length > 0 && <span className="absolute -top-1.5 -right-1.5 text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-cyan-400 text-slate-950">{cart.length}</span>}
            </button>
          </div>

          {/* NAVIGATION LINKS */}
          <div className="flex items-center justify-between md:justify-end gap-3 sm:gap-6 w-full md:w-auto border-t border-slate-800 pt-3 md:pt-0 md:border-t-0">
            <button onClick={() => setCurrentView("store")} className={`text-xs md:text-sm font-semibold transition-colors ${currentView === "store" ? "text-cyan-400" : "hover:text-cyan-400"}`}>Store Hub</button>
            <button onClick={() => setCurrentView("about")} className={`text-xs md:text-sm font-semibold transition-colors ${currentView === "about" ? "text-cyan-400" : "hover:text-cyan-400"}`}>About Us</button>
            <button onClick={() => setCurrentView("admin")} className={`text-xs md:text-sm font-semibold transition-colors ${currentView === "admin" ? "text-cyan-400" : "hover:text-cyan-400"}`}>⚙️ Admin Console</button>
            
            {/* Desktop Cart Button */}
            <button onClick={() => setShowCartDrawer(true)} className="relative p-3 rounded-xl bg-[#1C2541] border border-cyan-500/20 text-lg hidden md:block">
              🛒 {cart.length > 0 && <span className="absolute -top-1.5 -right-1.5 text-xs font-bold px-2 py-0.5 rounded-full bg-cyan-400 text-slate-950">{cart.length}</span>}
            </button>
          </div>
        </div>
      </header>

      {currentView !== "admin" && (
        <section className="bg-gradient-to-r from-slate-900 via-[#131C35] to-slate-900 border-b border-cyan-500/10 py-6">
          <div className="max-w-7xl mx-auto px-4 flex flex-col md:flex-row justify-between items-center gap-4">
            <div className="text-center md:text-left">
              <h4 className="font-bold text-cyan-400 text-sm"> Live Sheet Sync Tracker</h4>
              <p className="text-xs text-slate-400">Query your current order processing status instantly.</p>
            </div>
            <form onSubmit={handleTrackOrder} className="flex gap-2 w-full md:w-auto">
              <input type="tel" placeholder="Enter Phone Number" value={trackingPhone} onChange={(e) => setTrackingPhone(e.target.value)} className="bg-[#0B132B] border border-slate-700 rounded-lg px-4 py-2 text-sm text-white focus:outline-none focus:border-cyan-400 flex-1 md:w-64" />
              <button type="submit" className="bg-cyan-500 hover:bg-cyan-400 text-slate-950 px-5 py-2 rounded-lg font-bold text-sm transition-all shadow-md shrink-0">
                {trackingLoading ? "Scanning..." : "Track"}
              </button>
            </form>
          </div>
          
          <AnimatePresence>
            {trackedStatus && (
              <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="max-w-7xl mx-auto px-4 mt-4">
                <div className="p-4 rounded-xl bg-[#1C2541] border border-cyan-500/20 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                  {trackedStatus.status === "success" ? (
                    <>
                      <div>
                        <p className="text-xs text-slate-400 font-mono">Components Ordered: <span className="text-slate-200">{trackedStatus.details}</span></p>
                        <p className="text-xs text-slate-400 font-mono mt-1">Calculation: <span className="text-cyan-400">৳{trackedStatus.amount}</span></p>
                      </div>
                      <div className="flex items-center gap-2 w-full sm:w-auto justify-between sm:justify-end">
                        <span className="text-xs font-mono text-slate-400">Current Order Status:</span>
                        <span className={`text-xs px-3 py-1 rounded-full font-bold uppercase ${["paid", "done"].includes(trackedStatus.orderStatus.toLowerCase()) ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 shadow-[0_0_15px_rgba(16,185,129,0.2)]" : "bg-cyan-500/10 text-cyan-400 border border-cyan-500/30"}`}>
                          ● {trackedStatus.orderStatus}
                        </span>
                      </div>
                    </>
                  ) : (
                    <p className="text-sm text-red-400 font-mono">✕ No matching parameters located on our active matrix logs.</p>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </section>
      )}

      <main className="max-w-7xl mx-auto px-4 mt-10">
        {currentView === "store" && (
          <>
            {loadingInventory ? (
              <div className="text-center py-24 font-mono text-slate-400 text-sm animate-pulse">📡 Synchronizing with core database system layers...</div>
            ) : (
              Object.entries(categoriesMap).map(([category, items]) => (
                <section key={category} className="mb-14">
                  <h3 className="text-xl font-black text-slate-200 mb-6 flex items-center gap-3">
                    <span className="w-1.5 h-6 bg-cyan-400 rounded-full"></span>{category}
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
                    {items.map((product) => {
                      const isOut = product.qtyLeft <= 0;
                      return (
                        <div key={product.id} className={`bg-[#1C2541] border rounded-2xl p-4 flex flex-col hover:border-cyan-500/30 transition-all group ${isOut ? "border-red-500/20 opacity-60" : "border-slate-800"}`}>
                          <div className="relative aspect-video rounded-xl bg-slate-900 mb-4 overflow-hidden">
                            <img src={product.img} alt={product.name} className="w-full h-full object-cover opacity-80 group-hover:scale-105 transition-transform duration-300" />
                            <span className="absolute bottom-2 right-2 text-[10px] font-mono backdrop-blur px-2 py-0.5 rounded border bg-slate-950/80 text-cyan-400 border-slate-700">
                              {isOut ? "STOCK OUT" : `Stock Matrix: ${product.qtyLeft}`}
                            </span>
                          </div>
                          <div className="font-bold text-slate-200 mb-1 line-clamp-1">{product.name}</div>
                          <div className="text-lg font-black text-cyan-400 mb-4">৳{product.price}</div>
                          <button disabled={isOut} onClick={() => addToCart(product)} className={`w-full mt-auto py-2.5 rounded-xl font-bold transition-all text-sm active:scale-95 shadow-md ${isOut ? "bg-slate-800 text-slate-500 cursor-not-allowed" : "bg-cyan-500 hover:bg-cyan-400 text-slate-950 shadow-cyan-500/10"}`}>
                            {isOut ? "Unavailable" : "Add Component"}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </section>
              ))
            )}
          </>
        )}

        {currentView === "about" && (
          <div className="max-w-3xl mx-auto mt-16 text-center px-4">
            <div className="text-5xl mb-4">🥇</div>
            <h2 className="text-2xl md:text-3xl font-black text-white">World Robot Olympiad BD Gold Medalists</h2>
            <p className="text-slate-400 mt-4 leading-relaxed font-mono text-sm">
              We are engineering students from RUET. We understand the exact constraints of hardware precision. Every module available here is personally calibrated, selected, and approved for professional engineering workflows.
            </p>
          </div>
        )}

        {currentView === "admin" && (
          <div className="max-w-4xl mx-auto mt-6 bg-[#131C35] border border-slate-800 rounded-2xl p-4 md:p-6 shadow-2xl">
            {!isAdminAuthenticated ? (
              <div className="max-w-md mx-auto py-12 text-center space-y-4">
                <h3 className="text-lg font-black tracking-wide text-white">Security Gateway Authorization</h3>
                <p className="text-xs text-slate-400 font-mono">Input root matrix keycode parameters to activate administrative modes.</p>
                <input type="password" placeholder="Enter System Passcode" value={adminPasscode} onChange={(e) => setAdminPasscode(e.target.value)} className="w-full bg-[#0B132B] border border-slate-700 rounded-xl p-3 text-white text-center text-sm tracking-widest focus:outline-none focus:border-cyan-400" />
                <button onClick={handleAdminLogin} disabled={loading} className="w-full py-3 bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-sm rounded-xl disabled:opacity-50">
                  {loading ? "Authenticating Grid..." : "Unlock Master Array"}
                </button>
              </div>
            ) : (
              <div className="space-y-12">
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center border-b border-slate-800 pb-4 gap-3">
                  <div>
                    <h2 className="text-xl font-black text-white">⚙️ Master Terminal Control Array</h2>
                    <p className="text-xs text-slate-400 font-mono">Real-time spreadsheet synchronization dashboard.</p>
                  </div>
                  <button onClick={() => { setIsAdminAuthenticated(false); setAdminPasscode(""); }} className="text-xs px-3 py-1.5 border border-red-500/30 text-red-400 rounded-lg hover:bg-red-500/10 w-full sm:w-auto">Lock Terminal</button>
                </div>

                <section>
                  <h4 className="text-sm font-bold text-cyan-400 uppercase tracking-wider mb-4"> Forge New Catalog Entity</h4>
                  <form onSubmit={handleAddProduct} className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-[#1C2541] p-4 rounded-xl border border-slate-800">
                    <input required type="text" placeholder="Unique ID (e.g. robot_arm)" value={newProdId} onChange={(e) => setNewProdId(e.target.value)} className="bg-[#0B132B] border border-slate-700 rounded-lg p-2.5 text-xs text-white" />
                    <input required type="text" placeholder="Product Visible Name" value={newProdName} onChange={(e) => setNewProdName(e.target.value)} className="bg-[#0B132B] border border-slate-700 rounded-lg p-2.5 text-xs text-white" />
                    <select value={newProdCat} onChange={(e) => setNewProdCat(e.target.value)} className="bg-[#0B132B] border border-slate-700 rounded-lg p-2.5 text-xs text-white w-full">
                      <option value="Processing Units">Processing Units</option>
                      <option value="Sensors & Modules">Sensors & Modules</option>
                      <option value="Actuators & Motion">Actuators & Motion</option>
                      <option value="Displays & Inputs">Displays & Inputs</option>
                      <option value="Passives & Hardware">Passives & Hardware</option>
                      <option value="Complete Systems">Complete Systems</option>
                    </select>
                    <input required type="number" placeholder="Price (BDT)" value={newProdPrice} onChange={(e) => setNewProdPrice(e.target.value)} className="bg-[#0B132B] border border-slate-700 rounded-lg p-2.5 text-xs text-white" />
                    <input required type="number" placeholder="Initial Inventory Stock count" value={newProdStock} onChange={(e) => setNewProdStock(e.target.value)} className="bg-[#0B132B] border border-slate-700 rounded-lg p-2.5 text-xs text-white" />
                    <input type="url" placeholder="Image URL link (Optional)" value={newProdImg} onChange={(e) => setNewProdImg(e.target.value)} className="bg-[#0B132B] border border-slate-700 rounded-lg p-2.5 text-xs text-white" />
                    <button type="submit" disabled={loading} className="md:col-span-3 py-3 bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold rounded-xl text-xs transition-all">{loading ? "Synchronizing Layer..." : "Write To Cloud Database"}</button>
                  </form>
                </section>

                <section>
                  <h4 className="text-sm font-bold text-cyan-400 uppercase tracking-wider mb-4"> Dynamic Stock Registry Realignment</h4>
                  <div className="bg-[#1C2541] rounded-xl border border-slate-800 overflow-hidden overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs font-mono whitespace-nowrap">
                      <thead>
                        <tr className="bg-[#0B132B] border-b border-slate-800 text-slate-400">
                          <th className="p-3">ID Code</th>
                          <th className="p-3">Component Label</th>
                          <th className="p-3">Category Set</th>
                          <th className="p-3">Price</th>
                          <th className="p-3 w-32">Adjust Stock Count</th>
                        </tr>
                      </thead>
                      <tbody>
                        {products.map((p) => (
                          <tr key={p.id} className="border-b border-slate-800/60 hover:bg-slate-900/40">
                            <td className="p-3 text-cyan-400 font-bold">{p.id}</td>
                            <td className="p-3 text-slate-200">{p.name}</td>
                            <td className="p-3 text-slate-400">{p.category}</td>
                            <td className="p-3 text-slate-300">৳{p.price}</td>
                            <td className="p-3">
                              <input type="number" value={p.qtyLeft} onChange={(e) => handleUpdateStock(p.id, e.target.value)} className="w-20 bg-[#0B132B] border border-slate-700 rounded px-2 py-1 text-center text-white focus:border-cyan-400 text-xs font-bold" />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              </div>
            )}
          </div>
        )}
      </main>

      <AnimatePresence>
        {showCartDrawer && (
          <>
            <motion.div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-[50]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setShowCartDrawer(false)} />
            <motion.div className="fixed right-0 top-0 bottom-0 w-full sm:w-[440px] bg-[#131C35] border-l border-slate-800 z-[60] p-6 flex flex-col" initial={{ x: "100%" }} animate={{ x: 0 }} exit={{ x: "100%" }} transition={{ type: "spring", damping: 25 }}>
              <div className="flex justify-between items-center mb-6">
                <h3 className="text-lg font-black text-white">System Cart Buffer</h3>
                <button onClick={() => setShowCartDrawer(false)} className="text-slate-400 hover:text-white text-lg">✕</button>
              </div>
              <div className="flex-1 overflow-y-auto space-y-4 pr-1">
                {cart.length === 0 && <p className="text-slate-500 font-mono text-xs text-center mt-20">Cart registry is currently null.</p>}
                {cart.map((item) => (
                  <div key={item.id} className="bg-[#1C2541] p-4 rounded-xl border border-slate-800 flex justify-between items-center gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-sm text-slate-200 truncate">{item.name}</div>
                      <div className="text-xs text-cyan-400 font-mono mt-1">৳{item.price}</div>
                    </div>
                    <div className="flex items-center gap-2 bg-[#0B132B] p-1 rounded-lg border border-slate-800 shrink-0">
                      <button className="w-6 h-6 text-slate-400 hover:text-white" onClick={() => changeQty(item.id, -1)}>−</button>
                      <span className="font-mono text-xs text-white px-1">{item.qty}</span>
                      <button className="w-6 h-6 text-slate-400 hover:text-white" onClick={() => changeQty(item.id, 1)}>+</button>
                    </div>
                  </div>
                ))}
              </div>
              {cart.length > 0 && (
                <div className="pt-4 border-t border-slate-800">
                  <div className="flex justify-between font-mono font-bold text-sm mb-4"><span>Subtotal Matrix</span><span>৳{subtotal}</span></div>
                  <button onClick={() => { setShowCartDrawer(false); setShowCheckout(true); }} className="w-full py-3.5 bg-cyan-500 hover:bg-cyan-400 font-bold text-slate-950 text-sm rounded-xl transition-all shadow-lg shadow-cyan-500/10">Proceed to Checkout Terminal</button>
                </div>
              )}
            </motion.div>
          </>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showCheckout && (
          <motion.div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[70] flex items-center justify-center p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setShowCheckout(false)}>
            <motion.div className="bg-[#1C2541] border border-slate-800 w-full max-w-md rounded-2xl p-5 md:p-6 max-h-[90vh] overflow-y-auto" initial={{ scale: 0.95 }} animate={{ scale: 1 }} exit={{ scale: 0.95 }} onClick={(e) => e.stopPropagation()}>
              <h3 className="text-xl font-black text-white mb-6">Initialize Checkout Terminal</h3>
              <form onSubmit={handlePlaceOrder} className="space-y-4">
                <div>
                  <label className="text-xs font-bold text-cyan-400 tracking-wider uppercase">Full Name</label>
                  <input required type="text" value={name} onChange={(e) => setName(e.target.value)} className="w-full mt-2 bg-[#0B132B] border border-slate-700 rounded-xl p-3 text-white focus:outline-none focus:border-cyan-400 text-sm" />
                </div>
                <div>
                  <label className="text-xs font-bold text-cyan-400 tracking-wider uppercase">Active Contact Number</label>
                  <input required type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full mt-2 bg-[#0B132B] border border-slate-700 rounded-xl p-3 text-white focus:outline-none focus:border-cyan-400 text-sm" />
                </div>
                <div>
                  <label className="text-xs font-bold text-cyan-400 tracking-wider uppercase">WhatsApp Sync Number</label>
                  <input required type="tel" value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} className="w-full mt-2 bg-[#0B132B] border border-slate-700 rounded-xl p-3 text-white focus:outline-none focus:border-cyan-400 text-sm" placeholder="For automated status notifications" />
                </div>
                <div>
                  <label className="text-xs font-bold text-cyan-400 tracking-wider uppercase block mb-2">Payment Routing Channel</label>
                  <div className="grid grid-cols-2 gap-3">
                    {["RUET Campus Pickup", "bKash/Nagad Merchant Pay"].map((m) => (
                      <button key={m} type="button" onClick={() => setLogistics(m)} className={`py-3 px-2 text-xs font-bold border rounded-xl transition-all ${logistics === m ? "border-cyan-400 bg-cyan-500/10 text-cyan-400" : "border-slate-700 text-slate-400"}`}>{m === "RUET Campus Pickup" ? "RUET COD" : "bKash / Nagad"}</button>
                    ))}
                  </div>
                </div>

                {logistics === "bKash/Nagad Merchant Pay" && (
                  <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} className="bg-[#0B132B] border border-cyan-500/20 rounded-xl p-4 space-y-3">
                    <div className="text-xs text-slate-300 leading-relaxed font-mono">
                      ⚠️ <span className="text-cyan-400 font-bold">Payment Protocol:</span> Execute <span className="text-white font-bold">Send Money</span> to your configured merchant endpoint +8801648246637 <span className="text-emerald-400 font-black">PROMO ACTIVE:</span> Do not add extra cashout fees!
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-slate-400 tracking-wider uppercase">Transaction ID (TxnID)</label>
                      <input required type="text" value={txnId} onChange={(e) => setTxnId(e.target.value)} className="w-full mt-1 bg-[#1C2541] border border-slate-700 rounded-lg p-2 text-white focus:outline-none focus:border-cyan-400 text-xs font-mono" placeholder="8X9W2LKZ4" />
                    </div>
                  </motion.div>
                )}

                <div className="bg-[#0B132B] p-4 rounded-xl border border-slate-800 space-y-2 text-xs font-mono">
                  <div className="flex justify-between text-slate-400"><span>Components Net</span><span>৳{subtotal}</span></div>
                  <div className="flex justify-between text-sm font-bold border-t border-slate-800 pt-2 text-white"><span>Aggregate Total</span><span className="text-cyan-400">৳{totalAmount}</span></div>
                </div>

                <div className="flex gap-3 pt-2">
                  <button type="button" onClick={() => setShowCheckout(false)} className="flex-1 py-3 text-sm font-bold border border-slate-700 rounded-xl hover:bg-slate-800 text-slate-300">Cancel</button>
                  <button type="submit" disabled={loading} className="flex-1 py-3 text-sm font-bold bg-cyan-500 hover:bg-cyan-400 text-slate-950 rounded-xl shadow-lg disabled:opacity-50 transition-all">{loading ? "Transmitting..." : "Execute Matrix"}</button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {thankYouVisible && (
          <motion.div className="fixed bottom-8 left-1/2 -translate-x-1/2 bg-[#1C2541] border border-cyan-400 p-5 rounded-2xl shadow-2xl flex items-center gap-4 z-[100] w-[90%] max-w-sm" initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 40 }}>
            <span className="text-3xl shrink-0">📡</span>
            <div>
              <div className="font-bold text-white text-sm">Data Matrix Synchronized</div>
              <p className="text-xs text-slate-400 mt-0.5">Order logged as <span className="text-cyan-400 font-bold">"Received"</span>. Stock bounds updated.</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}