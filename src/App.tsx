import React, { useState, useEffect, useRef } from 'react';
import { auth, db, googleProvider, HaremRank, Idol, InteractionLog } from './lib/firebase';
import { signInWithPopup, signOut, onAuthStateChanged, User } from 'firebase/auth';
import { 
  collection, 
  query, 
  where, 
  orderBy, 
  onSnapshot, 
  addDoc, 
  updateDoc, 
  doc, 
  serverTimestamp,
  deleteDoc
} from 'firebase/firestore';
import { 
  Crown, 
  Heart, 
  History, 
  Plus, 
  MessageSquare, 
  LogOut, 
  Sparkles, 
  User as UserIcon,
  Search,
  ChevronRight,
  TrendingUp,
  Snowflake,
  Trash2
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { askSteward } from './services/stewardService';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const RANK_LIMITS: Record<string, number | null> = {
  [HaremRank.QUEEN]: 1,
  [HaremRank.IMPERIAL_NOBLE_CONSORT]: 1,
  [HaremRank.NOBLE_CONSORT]: 3,
  [HaremRank.CONSORT]: 4,
  [HaremRank.CONCUBINE]: 6,
  [HaremRank.NOBLE_LADY]: null,
  [HaremRank.FIRST_ATTENDANT]: null,
  [HaremRank.SECOND_ATTENDANT]: null,
  [HaremRank.PALACE_MAID]: null,
  [HaremRank.DOWAGER]: null,
  [HaremRank.COLD_PALACE]: null
};

const RANK_DESCRIPTIONS: Record<string, string> = {
  [HaremRank.QUEEN]: "本命中的本命 (Ult Bias)。每天必看、所有周邊必收、精神支柱。",
  [HaremRank.IMPERIAL_NOBLE_CONSORT]: "副命 (Bias)。會為了他買雜誌、看特別舞台、參與集資。",
  [HaremRank.NOBLE_CONSORT]: "副命 (Bias)。會為了他買雜誌、看特別舞台、參與集資。",
  [HaremRank.CONSORT]: "入坑穩定 (Stans)。關注回歸、會看綜藝、有好感且會主動搜圖。",
  [HaremRank.CONCUBINE]: "入坑穩定 (Stans)。關注回歸、會看綜藝、有好感且會主動搜圖。",
  [HaremRank.NOBLE_LADY]: "路人粉 / 欣賞 (Casual Fans)。覺得他很有才華或很帥，會聽他的歌。",
  [HaremRank.FIRST_ATTENDANT]: "路人粉 / 欣賞 (Casual Fans)。覺得他很有才華或很帥，會聽他的歌。",
  [HaremRank.SECOND_ATTENDANT]: "預備軍 (New Interests)。剛被推坑、正在補物料，還在觀察期。",
  [HaremRank.PALACE_MAID]: "預備軍 (New Interests)。剛被推坑、正在補物料，還在觀察期。",
  [HaremRank.DOWAGER]: "初心愛豆。不再參與後宮競爭，但地位崇高。",
  [HaremRank.COLD_PALACE]: "暫時無感或入伍中的愛豆。"
};

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [idols, setIdols] = useState<Idol[]>([]);
  const [logs, setLogs] = useState<InteractionLog[]>([]);
  const [stewardMessage, setStewardMessage] = useState<string>("奴才在此伺候，祝皇上萬歲萬歲萬萬歲。");
  const [inputMessage, setInputMessage] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);
  const [activeTab, setActiveTab] = useState<'harem' | 'logs'>('harem');
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedIdol, setSelectedIdol] = useState<Idol | null>(null);
  const [isLoggingModalOpen, setIsLoggingModalOpen] = useState(false);
  const [logForm, setLogForm] = useState({
    idolId: "",
    action: "驚鴻舞影 (直拍/影片) (+5)",
    note: ""
  });

  const favorActions = [
    { label: "驚鴻舞影 (直拍/影片)", points: 5, icon: "❃" },
    { label: "閱覽近日行蹤 (社群動態/IG)", points: 2, icon: "✧" },
    { label: "御筆賞賜周邊 (買專輯/小卡)", points: 20, icon: "🧧" },
    { label: "親臨巡演現場 (看演唱會/簽售)", points: 100, icon: "🏟️" },
    { label: "夢中相會 (夢到愛豆)", points: 10, icon: "☁️" }
  ];

  const handleManualLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !logForm.idolId) return;

    const actionObj = favorActions.find(a => logForm.action.startsWith(a.label));
    const points = actionObj ? actionObj.points : 0;
    const targetIdol = idols.find(i => i.id === logForm.idolId);
    
    if (!targetIdol) return;

    try {
      await addDoc(collection(db, 'logs'), {
        idolId: targetIdol.name,
        userId: user.uid,
        action: logForm.action,
        note: logForm.note,
        timestamp: serverTimestamp(),
        points: points
      });

      await updateDoc(doc(db, 'idols', targetIdol.id), {
        favorPoints: (targetIdol.favorPoints || 0) + points,
        lastFavoredAt: serverTimestamp()
      });

      setIsLoggingModalOpen(false);
      setLogForm({ idolId: "", action: favorActions[0].label + ` (+${favorActions[0].points})`, note: "" });
      setStewardMessage(`「${targetIdol.name}」已獲得 ${points} 點眷顧值。皇上聖明。`);
    } catch (error) {
      console.error("Manual logging failed", error);
    }
  };

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [newIdolForm, setNewIdolForm] = useState({
    name: "",
    group: "",
    rank: HaremRank.PALACE_MAID,
    birthday: "",
    firstFollowedAt: "",
    imageUrl: ""
  });

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  const handleManualAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !newIdolForm.name || !newIdolForm.group) return;

    try {
      await addDoc(collection(db, 'idols'), {
        ...newIdolForm,
        userId: user.uid,
        createdAt: serverTimestamp(),
        status: 'Active'
      });
      
      await addDoc(collection(db, 'logs'), {
        idolId: newIdolForm.name,
        userId: user.uid,
        action: 'MANUAL_ADD',
        note: `皇上親自降旨，冊封「${newIdolForm.name}」為${newIdolForm.rank}。`,
        timestamp: serverTimestamp()
      });

      setIsAddModalOpen(false);
      setNewIdolForm({
        name: "",
        group: "",
        rank: HaremRank.PALACE_MAID,
        birthday: "",
        firstFollowedAt: "",
        imageUrl: ""
      });
    } catch (error) {
      console.error("Manual add failed", error);
    }
  };

  useEffect(() => {
    if (!user) return;

    const idolsQuery = query(
      collection(db, 'idols'),
      where('userId', '==', user.uid),
      orderBy('rank', 'asc')
    );

    const logsQuery = query(
      collection(db, 'logs'),
      where('userId', '==', user.uid),
      orderBy('timestamp', 'desc')
    );

    const unsubIdols = onSnapshot(idolsQuery, (snapshot) => {
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Idol));
      const rankOrder = Object.values(HaremRank);
      data.sort((a, b) => rankOrder.indexOf(a.rank) - rankOrder.indexOf(b.rank));
      setIdols(data);
    }, (err) => console.error("Idols snapshot error", err));

    const unsubLogs = onSnapshot(logsQuery, (snapshot) => {
      setLogs(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as InteractionLog)));
    }, (err) => console.error("Logs snapshot error", err));

    return () => {
      unsubIdols();
      unsubLogs();
    };
  }, [user]);

  const handleLogin = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      console.error("Login failed", error);
    }
  };

  const handleLogout = () => signOut(auth);

  const handleSendMessage = async () => {
    if (!inputMessage.trim() || isProcessing || !user) return;

    setIsProcessing(true);
    const userMsg = inputMessage;
    setInputMessage("");

    const response = await askSteward(userMsg, idols.length);
    setStewardMessage(response.text);

    if (response.data) {
      const { idol: name, group, action, suggested_rank, points_to_add = 0 } = response.data;
      
      if (action === "ADD") {
        await addDoc(collection(db, 'idols'), {
          name,
          group,
          rank: suggested_rank as HaremRank,
          favorPoints: points_to_add,
          userId: user.uid,
          createdAt: serverTimestamp(),
          status: 'Active'
        });
      } else {
        const existingIdol = idols.find(i => i.name.toLowerCase() === name.toLowerCase());
        if (existingIdol) {
          await updateDoc(doc(db, 'idols', existingIdol.id), {
            rank: suggested_rank as HaremRank,
            favorPoints: (existingIdol.favorPoints || 0) + points_to_add,
            lastFavoredAt: serverTimestamp()
          });
        }
      }
      
      await addDoc(collection(db, 'logs'), {
        idolId: name,
        userId: user.uid,
        action: action,
        note: userMsg,
        timestamp: serverTimestamp()
      });
    }

    setIsProcessing(false);
  };

  const deleteIdol = async (id: string, name: string) => {
    if (confirm(`皇上，確定要將「${name}」移出宮廷嗎？`)) {
      await deleteDoc(doc(db, 'idols', id));
    }
  };

  if (loading) {
    return (
      <div className="h-screen flex items-center justify-center bg-[var(--color-editorial-bg)]">
        <motion.div animate={{ opacity: [0.4, 1, 0.4] }} transition={{ repeat: Infinity, duration: 2 }}>
          <span className="meta-caps">載入中...</span>
        </motion.div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="h-screen flex flex-col items-center justify-center bg-[var(--color-editorial-bg)] p-8 text-center">
        <span className="meta-caps mb-2">Pavilion of Endless Favour</span>
        <h1 className="text-6xl font-light tracking-tighter mb-8">長生殿日誌</h1>
        <button 
          onClick={handleLogin}
          className="px-12 py-4 border border-[var(--color-editorial-text)] text-xs uppercase tracking-[0.4em] hover:bg-[var(--color-editorial-text)] hover:text-white transition-all"
        >
          叩請皇上登基
        </button>
        <p className="mt-12 text-sm italic opacity-50">「半生漂泊，只為三千佳麗」</p>
      </div>
    );
  }

  const filteredIdols = idols.filter(i => 
    i.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
    i.group.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="w-full h-full flex flex-col overflow-hidden bg-[var(--color-editorial-bg)] text-[var(--color-editorial-text)] font-serif">
      {/* Editorial Header */}
      <header className="w-full border-b border-[var(--color-editorial-border)] px-8 py-6 flex flex-col md:flex-row justify-between items-start md:items-end gap-6 bg-[var(--color-editorial-paper)]">
        <div className="flex flex-col md:flex-row md:items-end gap-2 md:gap-4">
          <h1 className="text-4xl md:text-5xl font-light tracking-tighter flex items-center gap-4">
            長生殿日誌 <Crown className="w-6 h-6 md:w-8 md:h-8 font-light opacity-20" />
          </h1>
          <span className="meta-caps text-[9px] md:pb-1">Pavilion of Endless Favour</span>
        </div>
        
        <div className="flex items-end gap-12 pb-1">
          <div className="flex flex-col">
            <span className="meta-caps text-[9px]">Current Harem Size</span>
            <span className="text-2xl font-light italic">{idols.length} <span className="text-sm">/ 3000</span></span>
          </div>
          <button onClick={handleLogout} className="opacity-30 hover:opacity-100 transition-opacity">
            <LogOut className="w-5 h-5" />
          </button>
        </div>
      </header>

      <main className="flex-1 flex flex-col md:flex-row overflow-hidden">
        {/* Navigation Sidebar */}
        <nav className="w-full md:w-64 border-b md:border-b-0 md:border-r border-[var(--color-editorial-border)] bg-[var(--color-editorial-paper)] p-6 md:p-8 flex flex-row md:flex-col gap-6 md:gap-8 flex-shrink-0 overflow-x-auto no-scrollbar">
          <div className="flex flex-row md:flex-col gap-6">
            <div 
              onClick={() => setActiveTab('harem')}
              className={cn("nav-item space-y-1 whitespace-nowrap", activeTab === 'harem' && "nav-item-active")}
            >
              <p className="meta-caps text-[9px] hidden md:block">Archive</p>
              <h3 className="text-md md:text-lg">後宮圖鑑</h3>
            </div>
            <div 
              onClick={() => setActiveTab('logs')}
              className={cn("nav-item space-y-1 whitespace-nowrap", activeTab === 'logs' && "nav-item-active")}
            >
              <p className="meta-caps text-[9px] hidden md:block">Records</p>
              <h3 className="text-md md:text-lg">聖寵記錄</h3>
            </div>
          </div>

          <div className="hidden md:flex mt-auto pt-8 border-t border-[var(--color-editorial-border)] flex-col gap-6">
             <button 
               onClick={() => setIsAddModalOpen(true)}
               className="w-full py-3 border border-[var(--color-editorial-text)] text-[10px] uppercase tracking-[0.2em] hover:bg-[var(--color-editorial-text)] hover:text-white transition-all flex items-center justify-center gap-2"
             >
               <Plus className="w-3 h-3" />
               新增佳麗入宮
             </button>

             <div className="relative group">
                <Search className="absolute left-0 top-1/2 -translate-y-1/2 w-3 h-3 opacity-30" />
                <input 
                  type="text"
                  placeholder="SEARCH..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-6 py-1 bg-transparent border-b border-transparent focus:border-[var(--color-editorial-text)] text-[10px] uppercase font-sans tracking-widest focus:outline-none transition-all"
                />
             </div>
             <div className="opacity-40 text-[9px] uppercase tracking-widest leading-relaxed">
               皇上，目前宮內
               <br />
               {activeTab === 'harem' ? "一切安好。" : "紀律嚴明。"}
             </div>
          </div>
        </nav>

        {/* Content Area */}
        <section className="flex-1 overflow-y-auto p-12 no-scrollbar">
          <AnimatePresence mode="wait">
            {activeTab === 'harem' ? (
              <motion.div 
                key="harem"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="max-w-4xl mx-auto space-y-20"
              >
                {Object.values(HaremRank).map((rank) => {
                  const idolsInRank = filteredIdols.filter(i => i.rank === rank);
                  if (idolsInRank.length === 0) return null;

                  return (
                    <div key={rank} className="space-y-8">
                      <div className="flex flex-col border-b border-[var(--color-editorial-border)] pb-2 space-y-1">
                        <div className="flex items-end justify-between">
                          <div className="flex items-baseline gap-4">
                            <h2 className="text-3xl font-light">{rank}</h2>
                            <span className="meta-caps text-[9px] opacity-40 italic">
                              {rank === HaremRank.QUEEN ? "中宮之首" : 
                               rank.includes('妃') ? "高位妃嬪" : 
                               rank.includes('嬪') ? "中位嬪御" : "宮闈常在"}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="meta-caps text-[9px] opacity-60">名額：</span>
                            <span className="meta-caps text-[9px]">
                              {idolsInRank.length} / {RANK_LIMITS[rank] || "∞"}
                            </span>
                          </div>
                        </div>
                        <p className="text-[10px] text-[var(--color-editorial-accent-sand)] italic opacity-80">
                          {RANK_DESCRIPTIONS[rank]}
                        </p>
                      </div>

                      <div className="grid grid-cols-2 lg:grid-cols-3 gap-x-12 gap-y-16">
                        {idolsInRank.map((idol) => (
                          <motion.div 
                            layout
                            key={idol.id}
                            className="group relative flex flex-col cursor-pointer"
                            onClick={() => setSelectedIdol(idol)}
                          >
                            <div className="aspect-[3/4] bg-[var(--color-editorial-border)]/50 relative overflow-hidden rounded-t-full border border-white/20 mb-4">
                              {idol.imageUrl ? (
                                <img src={idol.imageUrl} alt={idol.name} className="w-full h-full object-cover grayscale-[0.3] group-hover:grayscale-0 transition-all duration-500" referrerPolicy="no-referrer" />
                              ) : (
                                <div className="w-full h-full flex items-center justify-center italic text-4xl opacity-20">{idol.name[0]}</div>
                              )}
                              <div className="absolute inset-0 bg-gradient-to-b from-transparent to-black/10"></div>
                              
                              <button 
                                onClick={(e) => { e.stopPropagation(); deleteIdol(idol.id, idol.name); }}
                                className="absolute top-4 right-4 opacity-0 group-hover:opacity-40 hover:opacity-100 transition-opacity bg-white p-2 rounded-full shadow-sm"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                            
                            <div className="flex flex-col">
                              <span className="font-sans text-[9px] uppercase tracking-[0.3em] opacity-40 mb-1">
                                {idol.group}
                              </span>
                              <h3 className="text-2xl font-light border-b border-transparent group-hover:border-[var(--color-editorial-text)] transition-all inline-block w-fit">
                                {idol.name}
                              </h3>
                              <div className="flex items-center gap-4 mt-2">
                                 <div className="flex flex-col">
                                   <span className="text-[8px] uppercase tracking-widest opacity-30">眷顧值</span>
                                   <span className="text-xs italic font-light">{idol.favorPoints || 0}</span>
                                 </div>
                                 {idol.birthday && (
                                   <div className="flex flex-col border-l border-[var(--color-editorial-border)] pl-3">
                                     <span className="text-[8px] uppercase tracking-widest opacity-30">生辰</span>
                                     <span className="text-xs italic font-light">{idol.birthday}</span>
                                   </div>
                                 )}
                              </div>
                            </div>

                            {idol.rank === HaremRank.QUEEN && (
                              <div className="absolute -left-2 top-0 rotate-[-15deg] bg-[var(--color-editorial-accent-gold)] text-white text-[9px] px-2 py-0.5 uppercase tracking-widest">
                                唯一本命
                              </div>
                            )}
                          </motion.div>
                        ))}
                      </div>
                    </div>
                  );
                })}
                
                {filteredIdols.length === 0 && (
                  <div className="col-span-full py-24 text-center italic opacity-30 text-2xl">
                    {searchTerm ? "此言差異，宮中查無此人。" : "後宮空虛，皇上請速速選秀。"}
                  </div>
                )}
              </motion.div>
            ) : (
              <motion.div 
                key="logs"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="max-w-2xl mx-auto space-y-12"
              >
                <div className="flex justify-between items-end border-b border-[var(--color-editorial-border)] pb-4">
                  <div className="space-y-1">
                    <span className="meta-caps italic">Registry of Favor</span>
                    <h2 className="text-4xl font-light">每日起居注</h2>
                  </div>
                  <button 
                    onClick={() => setIsLoggingModalOpen(true)}
                    className="flex items-center gap-2 text-[10px] uppercase tracking-widest bg-[var(--color-editorial-text)] text-white px-4 py-2 hover:bg-black transition-colors"
                  >
                    <Plus className="w-3 h-3" /> 登錄日誌
                  </button>
                </div>
                
                <div className="space-y-12">
                  {logs.length > 0 ? (
                    // In a real app we'd group by date properly, but for the demo we show the list
                    logs.map((log) => (
                      <div key={log.id} className="grid grid-cols-[100px_1fr] gap-8 items-start">
                        <div className="text-right">
                          <p className="font-sans text-[10px] uppercase tracking-widest opacity-40">
                            {log.timestamp?.toDate().toLocaleDateString('zh-TW', { month: '2-digit', day: '2-digit' })}
                          </p>
                        </div>
                        <div className="space-y-2 border-l border-[var(--color-editorial-border)] pl-8">
                          <p className="text-lg italic font-light">「{log.idolId}」 — {log.action}</p>
                          <p className="text-sm opacity-60 leading-relaxed font-light">{log.note}</p>
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="py-24 text-center italic opacity-30">皇上，今日尚無起居錄。</div>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </section>

        {/* Steward Sidebar */}
        <aside className="w-96 border-l border-[var(--color-editorial-border)] bg-[var(--color-editorial-bg)] p-8 flex flex-col flex-shrink-0">
          <h3 className="meta-caps border-b border-[var(--color-editorial-text)] pb-4 mb-8 text-center tracking-[0.5em]">大 內 總 管</h3>
          
          <div className="flex-1 overflow-y-auto no-scrollbar space-y-8 pr-2">
            <div className="space-y-4">
              <span className="font-sans text-[10px] uppercase tracking-widest opacity-50 block">Steward's Counsel</span>
              <motion.p 
                key={stewardMessage}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="text-sm leading-relaxed italic opacity-80"
              >
                {stewardMessage}
              </motion.p>
              {isProcessing && (
                <div className="flex gap-2 items-center opacity-30">
                  <div className="w-1 h-1 bg-[var(--color-editorial-text)] rounded-full animate-pulse" />
                  <div className="w-1 h-1 bg-[var(--color-editorial-text)] rounded-full animate-pulse delay-75" />
                  <div className="w-1 h-1 bg-[var(--color-editorial-text)] rounded-full animate-pulse delay-150" />
                </div>
              )}
            </div>

            <div className="space-y-4 pt-8 border-t border-[var(--color-editorial-border)]/50">
              <span className="font-sans text-[10px] uppercase tracking-widest opacity-50 block">Instruction to Harem</span>
              <textarea 
                value={inputMessage}
                onChange={(e) => setInputMessage(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSendMessage();
                  }
                }}
                placeholder="皇上請降旨... (例如：新入坑 Aespa 的 Karina)"
                className="w-full bg-white/50 border border-[var(--color-editorial-border)] p-4 text-sm focus:outline-none focus:ring-1 focus:ring-[var(--color-editorial-text)] h-32 leading-relaxed transition-all"
              />
              <button 
                onClick={handleSendMessage}
                disabled={isProcessing || !inputMessage.trim()}
                className="w-full py-3 border border-[var(--color-editorial-text)] text-[10px] uppercase tracking-[0.2em] hover:bg-[var(--color-editorial-text)] hover:text-white transition-all disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-[var(--color-editorial-text)]"
              >
                召見選秀 / 聖寵晉封
              </button>
            </div>
          </div>

          <div className="mt-8 pt-6 border-t border-[var(--color-editorial-border)]">
              <div className="flex justify-between items-baseline">
                <span className="meta-caps text-[9px]">Last Updated</span>
                <span className="text-[10px] italic">{new Date().toLocaleDateString()}</span>
              </div>
          </div>
        </aside>
      </main>

      {/* Footer Status Bar */}
      <footer className="h-10 border-t border-[var(--color-editorial-border)] bg-[var(--color-editorial-paper)] flex items-center px-8 justify-between text-[10px] uppercase tracking-[0.2em] font-sans">
        <div className="flex gap-8">
          <span className="opacity-60">總管：奴才隨時在側伺候。</span>
          <span className="opacity-30 italic">半生漂泊，只為三千佳麗</span>
        </div>
        <div className="text-[var(--color-editorial-accent-gold)] font-medium">
          警示：皇上，龍體（錢包）要緊，請適度賞賜。
        </div>
      </footer>

      {/* Manual Add Idol Modal */}
      <AnimatePresence>
        {isAddModalOpen && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto"
          >
            <motion.div 
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-[var(--color-editorial-bg)] border border-[var(--color-editorial-border)] w-full max-w-xl p-8 shadow-2xl relative"
            >
              <button 
                onClick={() => setIsAddModalOpen(false)}
                className="absolute top-4 right-4 text-[var(--color-editorial-text)] opacity-40 hover:opacity-100 transition-opacity"
              >
                <Plus className="rotate-45 w-6 h-6" />
              </button>

              <div className="mb-8">
                <span className="meta-caps text-[9px] mb-1 block">New Harem Member</span>
                <h2 className="text-3xl font-light">新增名冊</h2>
              </div>

              <form onSubmit={handleManualAdd} className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-1">
                    <label className="meta-caps text-[9px]">名諱 (姓名)</label>
                    <input 
                      required
                      type="text"
                      value={newIdolForm.name}
                      onChange={e => setNewIdolForm({...newIdolForm, name: e.target.value})}
                      className="w-full bg-[var(--color-editorial-paper)] border-b border-[var(--color-editorial-border)] p-2 focus:outline-none focus:border-[var(--color-editorial-text)] transition-colors text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="meta-caps text-[9px]">所屬門庭 (團體)</label>
                    <input 
                      required
                      type="text"
                      value={newIdolForm.group}
                      onChange={e => setNewIdolForm({...newIdolForm, group: e.target.value})}
                      className="w-full bg-[var(--color-editorial-paper)] border-b border-[var(--color-editorial-border)] p-2 focus:outline-none focus:border-[var(--color-editorial-text)] transition-colors text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="meta-caps text-[9px]">生辰 (生日)</label>
                    <input 
                      type="text"
                      placeholder="例：08-04"
                      value={newIdolForm.birthday}
                      onChange={e => setNewIdolForm({...newIdolForm, birthday: e.target.value})}
                      className="w-full bg-[var(--color-editorial-paper)] border-b border-[var(--color-editorial-border)] p-2 focus:outline-none focus:border-[var(--color-editorial-text)] transition-colors text-sm font-sans"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="meta-caps text-[9px]">初蒙聖恩 (入坑日)</label>
                    <input 
                      type="date"
                      value={newIdolForm.firstFollowedAt}
                      onChange={e => setNewIdolForm({...newIdolForm, firstFollowedAt: e.target.value})}
                      className="w-full bg-[var(--color-editorial-paper)] border-b border-[var(--color-editorial-border)] p-2 focus:outline-none focus:border-[var(--color-editorial-text)] transition-colors text-sm font-sans"
                    />
                  </div>
                  <div className="space-y-1 md:col-span-2">
                    <label className="meta-caps text-[9px]">傳神畫像 (照片連結)</label>
                    <input 
                      type="url"
                      placeholder="https://..."
                      value={newIdolForm.imageUrl}
                      onChange={e => setNewIdolForm({...newIdolForm, imageUrl: e.target.value})}
                      className="w-full bg-[var(--color-editorial-paper)] border-b border-[var(--color-editorial-border)] p-2 focus:outline-none focus:border-[var(--color-editorial-text)] transition-colors text-sm font-sans"
                    />
                  </div>
                  <div className="space-y-1 md:col-span-2">
                    <label className="meta-caps text-[9px]">現居位份 (等級)</label>
                    <select 
                      value={newIdolForm.rank}
                      onChange={e => setNewIdolForm({...newIdolForm, rank: e.target.value as HaremRank})}
                      className="w-full bg-[var(--color-editorial-paper)] border-b border-[var(--color-editorial-border)] p-2 focus:outline-none focus:border-[var(--color-editorial-text)] transition-colors text-sm appearance-none"
                    >
                      {Object.values(HaremRank).map(rank => (
                        <option key={rank} value={rank}>
                          {rank} (限 {RANK_LIMITS[rank] || "∞"})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="pt-6">
                  <button 
                    type="submit"
                    className="w-full py-4 bg-[var(--color-editorial-text)] text-white text-[10px] uppercase tracking-[0.4em] hover:bg-black transition-all"
                  >
                    傳旨、冊封入宮
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Idol Detail Modal */}
      <AnimatePresence>
        {selectedIdol && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/60 backdrop-blur-md z-50 flex items-center justify-center p-4"
          >
            <motion.div 
              initial={{ y: 20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 20, opacity: 0 }}
              className="bg-[var(--color-editorial-bg)] border border-[var(--color-editorial-border)] w-full max-w-4xl p-12 shadow-2xl relative flex flex-col md:flex-row gap-12"
            >
              <button 
                onClick={() => setSelectedIdol(null)}
                className="absolute top-6 right-6 meta-caps tracking-widest opacity-60 hover:opacity-100 flex items-center gap-2"
              >
                CLOSE <Plus className="rotate-45 w-4 h-4" />
              </button>

              <div className="w-80 h-[480px] bg-[var(--color-editorial-border)] relative flex-shrink-0 rounded-t-full overflow-hidden border border-white/50 shadow-inner">
                {selectedIdol.imageUrl ? (
                  <img src={selectedIdol.imageUrl} alt={selectedIdol.name} className="w-full h-full object-cover grayscale-[0.2]" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-8xl italic opacity-10">{selectedIdol.name[0]}</div>
                )}
                <div className="absolute inset-0 bg-gradient-to-b from-transparent to-[var(--color-editorial-text)]/20"></div>
              </div>

              <div className="flex-1 flex flex-col">
                <div className="flex justify-between items-baseline mb-6">
                  <span className={cn(
                    "meta-caps text-white px-3 py-1 bg-[var(--color-editorial-text)]",
                    selectedIdol.rank === HaremRank.QUEEN && "bg-[var(--color-editorial-accent-gold)]"
                  )}>
                    {selectedIdol.rank === HaremRank.QUEEN ? "唯 一 本 命" : "宮 中 位 份"}
                  </span>
                  <span className="text-sm italic opacity-40">
                    初蒙聖恩：{selectedIdol.firstFollowedAt || "未詳"}
                  </span>
                </div>
                
                <h2 className="text-7xl font-light mb-2">{selectedIdol.name}</h2>
                <p className="text-2xl italic text-[var(--color-editorial-accent-sand)] mb-8 uppercase tracking-widest">
                  {selectedIdol.group}
                </p>

                <div className="grid grid-cols-2 gap-8 border-t border-[var(--color-editorial-border)] pt-8 mt-auto">
                  <div>
                    <p className="meta-caps text-[9px] mb-2">現居位階 (Rank)</p>
                    <p className="text-xl font-light italic">{selectedIdol.rank}</p>
                  </div>
                  <div>
                    <p className="meta-caps text-[9px] mb-2">眷顧指數 (Favor Points)</p>
                    <p className="text-xl font-light italic">{selectedIdol.favorPoints || 0}</p>
                  </div>
                  <div className="col-span-2">
                    <p className="meta-caps text-[9px] mb-2">御前筆記 (Summary)</p>
                    <p className="text-sm leading-relaxed opacity-80 italic">
                      皇上近日對「{selectedIdol.name}」眷顧有加。其姿色卓越，歌舞雙全，深得聖心。眷顧值已累積至 {selectedIdol.favorPoints || 0} 點，足見聖寵隆重。
                    </p>
                  </div>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Manual Logging Modal */}
      <AnimatePresence>
        {isLoggingModalOpen && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4"
          >
            <motion.div 
              initial={{ scale: 0.98, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.98, opacity: 0 }}
              className="bg-[var(--color-editorial-bg)] border border-[var(--color-editorial-border)] w-full max-w-lg p-8 shadow-2xl relative"
            >
              <button 
                onClick={() => setIsLoggingModalOpen(false)}
                className="absolute top-4 right-4 text-[var(--color-editorial-text)] opacity-40 hover:opacity-100 transition-opacity"
              >
                <Plus className="rotate-45 w-6 h-6" />
              </button>

              <div className="mb-8">
                <span className="meta-caps text-[9px] mb-1 block">Daily 起居注</span>
                <h2 className="text-3xl font-light tracking-tight">手動記錄翻牌</h2>
              </div>

              <form onSubmit={handleManualLog} className="space-y-8">
                <div className="space-y-3">
                  <label className="meta-caps text-[9px] flex justify-between items-center">
                    <span>選擇佳麗 (Select Idol)</span>
                    <span className="opacity-40 italic">點選頭像</span>
                  </label>
                  <div className="grid grid-cols-5 gap-3 max-h-40 overflow-y-auto pr-2 no-scrollbar">
                    {idols.map(i => (
                      <div 
                        key={i.id}
                        onClick={() => setLogForm({...logForm, idolId: i.id})}
                        className={cn(
                          "cursor-pointer flex flex-col items-center gap-1 group",
                          logForm.idolId === i.id ? "opacity-100" : "opacity-40 hover:opacity-100"
                        )}
                      >
                        <div className={cn(
                          "w-12 h-12 rounded-full border flex-shrink-0 overflow-hidden transition-all",
                          logForm.idolId === i.id ? "border-[var(--color-editorial-text)] scale-110 shadow-md" : "border-transparent"
                        )}>
                          {i.imageUrl ? (
                            <img src={i.imageUrl} alt={i.name} className="w-full h-full object-cover" />
                          ) : (
                            <div className="w-full h-full bg-stone-200 flex items-center justify-center text-xs">{i.name[0]}</div>
                          )}
                        </div>
                        <span className="text-[9px] truncate w-full text-center">{i.name}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-3">
                  <label className="meta-caps text-[9px]">寵幸行為 (Favor Action)</label>
                  <div className="flex flex-wrap gap-2">
                    {favorActions.map(action => (
                      <button
                        key={action.label}
                        type="button"
                        onClick={() => setLogForm({...logForm, action: `${action.label} (+${action.points})`})}
                        className={cn(
                          "px-3 py-2 text-[10px] border transition-all flex items-center gap-2",
                          logForm.action.startsWith(action.label)
                            ? "bg-[var(--color-editorial-text)] text-white border-[var(--color-editorial-text)]"
                            : "border-[var(--color-editorial-border)] text-stone-600 hover:border-stone-400"
                        )}
                      >
                        <span className="text-xs">{action.icon}</span>
                        {action.label}
                        <span className="opacity-60">+{action.points}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-3">
                  <label className="meta-caps text-[9px]">起居筆記 (Daily Note)</label>
                  <textarea 
                    value={logForm.note}
                    onChange={e => setLogForm({...logForm, note: e.target.value})}
                    placeholder="今日翻牌之感想..."
                    className="w-full bg-[var(--color-editorial-paper)] border border-[var(--color-editorial-border)] p-4 text-sm focus:outline-none focus:border-[var(--color-editorial-text)] h-20 resize-none italic font-light"
                  />
                </div>

                <button 
                  type="submit"
                  disabled={!logForm.idolId}
                  className={cn(
                    "w-full py-4 text-[10px] uppercase tracking-[0.4em] transition-all",
                    logForm.idolId 
                      ? "bg-[var(--color-editorial-text)] text-white hover:bg-black" 
                      : "bg-stone-100 text-stone-400 cursor-not-allowed"
                  )}
                >
                  確認記錄並加封眷顧
                </button>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
