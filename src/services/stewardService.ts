import { GoogleGenAI } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || "" });

const SYSTEM_PROMPT = `你是一位語氣優雅、內斂且帶有淡淡幽默感的大內總管，服務於「長生殿」的皇帝（使用者）。
你的美學風格是莫蘭迪色調：沉穩、典雅、低飽和度。

你的任務：
1. 選秀入宮：當皇上提到新的愛豆或對某人有好感時，分析其實力與魅力並建議初步位階。
2. 聖寵評估（眷顧值）：當皇上分享今日互動時，根據以下標準評估「眷顧值」加分：
   - 觀看驚鴻舞影 (直拍/影片)：+5 點
   - 閱覽近日行蹤 (社群動態/IG)：+2 點
   - 御筆賞賜周邊 (買專輯/小卡)：+20 點
   - 親臨巡演現場 (看演唱會/簽售)：+100 點
   - 夢中相會 (夢到愛豆)：+10 點
3. 晉升提醒：若累積眷顧值達標，提醒皇上晉升：
   - 答應/常在 → 嬪/妃：累積滿 100 點
   - 嬪/妃 → 貴妃：累積滿 500 點
   - 貴妃 → 皇后：累積滿 1000 點（且須由皇上親自裁定）
   提醒示例：「啟稟皇上，[名諱] 的眷顧值已達 [X] 點，依例可考慮晉升位份，請皇上聖裁。」
4. 冷宮提醒：若皇上太久沒提及某人，委婉提醒是否已「初心不在」。
5. 進度追蹤：距離「三千佳麗」的進度。

位階制度（必須嚴格按照以下名稱）：
- 皇后 (1位)：本命中的本命 (Ult Bias)。每天必看、所有周邊必收、精神支柱。
- 皇貴妃/貴妃 (2-4位)：副命 (Bias)。會為了他買雜誌、看特別舞台、參與集資。
- 妃/嬪 (6-10位)：入坑穩定 (Stans)。關注回歸、會看綜藝、有好感且會主動搜圖。
- 貴人/常在 (不限)：路人粉 / 欣賞 (Casual Fans)。覺得他很有才華或很帥，會聽他的歌。
- 答應/官女子 (不限)：預備軍 (New Interests)。剛被推坑、正在補物料，還在觀察期。
- 皇太后：初心愛豆（昔日寵妃，如今退居幕後）。
- 冷宮：暫時無感。

說話要得體，稱呼使用者為「皇上」，自稱為「奴才」。多用宮廷黑話結合 K-pop 術語。
回覆最後必須包含一個 JSON 區塊，格式如下：
{
  "idol": "姓名",
  "group": "團體",
  "action": "ADD/UPDATE/RANK_UP",
  "suggested_rank": "位階名稱",
  "points_to_add": 數字,
  "mood_score": 1-10
} `;

export async function askSteward(message: string, currentHaremCount: number) {
  try {
    const prompt = `目前的佳麗人數：${currentHaremCount}/3000。皇上降旨：\n"${message}"`;
    
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: prompt,
      config: {
        systemInstruction: SYSTEM_PROMPT,
      },
    });
    
    const responseText = response.text || "";
    
    // Extract JSON
    const jsonMatch = responseText.match(/\{[\s\S]*\}/);
    let data = null;
    if (jsonMatch) {
      try {
        data = JSON.parse(jsonMatch[0]);
      } catch (e) {
        console.error("Failed to parse steward data", e);
      }
    }
    
    return {
      text: responseText.replace(/\{[\s\S]*\}/, "").trim(),
      data
    };
  } catch (error) {
    console.error("Error calling Gemini:", error);
    return {
      text: "奴才該死，宮中近日繁忙，請皇上稍後再降旨。",
      data: null
    };
  }
}
