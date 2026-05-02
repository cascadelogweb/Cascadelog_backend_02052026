const supabase = require("../Config/supabase");

const getDailyChallenge = async (req, res) => {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    
    console.log(`[DEBUG] Querying Daily Challenge: role=dailyTasks, visibility=true, date <= ${new Date().toISOString()}`);
    const { data, error } = await supabase
      .from("admin_uploads")
      .select("*")
      .eq("role", "dailyTasks")
      .eq("visibility", true)
      .lte("created_at", new Date().toISOString())
      .order("created_at", { ascending: false })
      .limit(1)
      .single();

    if (error) {
      console.log(`[DEBUG] Daily Challenge Error: ${error.code} - ${error.message}`);
      if (error.code === 'PGRST116') {
        return res.status(404).json({ message: "No daily challenge assigned for today." });
      }
      throw error;
    }
    console.log(`[DEBUG] Daily Challenge Found: ${data.id} - ${data.title}`);

    if (data) {
        try {
            const fetchText = async (url) => { if(!url) return ""; const r = await fetch(url); return await r.text(); };
            const [html, css] = await Promise.all([
              fetchText(data.html_code),
              fetchText(data.css_code)
            ]);
            data.htmlContent = html;
            data.cssContent = css;
        } catch (e) {
            data.htmlContent = "";
            data.cssContent = "";
        }
    }

    console.log("[DEBUG] DAILY CHALLENGE DATA (with content):", data);
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

const getBattles = async (req, res) => {
  try {
    const { data, error } = await supabase
      .from("admin_uploads")
      .select("*")
      .eq("role", "cssBattles")
      .eq("visibility", true);

    if (error) throw error;

    // Pre-fetch content for the frontend to avoid browser fetch issues
    const battlesWithContent = await Promise.all((data || []).map(async (battle) => {
      try {
        const fetchText = async (url) => { if(!url) return ""; const r = await fetch(url); return await r.text(); };
        const [html, css] = await Promise.all([
          fetchText(battle.html_code),
          fetchText(battle.css_code)
        ]);
        return { ...battle, htmlContent: html, cssContent: css };
      } catch (e) {
        return { ...battle, htmlContent: "", cssContent: "" };
      }
    }));

    console.log(`[DEBUG] Battles fetched with content for ${battlesWithContent.length} items`);
    res.json(battlesWithContent);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

const getChallengeById = async (req, res) => {
    try {
        const { id } = req.params;
        const { data, error } = await supabase
            .from("admin_uploads")
            .select("*")
            .eq("id", id)
            .single();
        
        if (error) throw error;
        res.json(data);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

module.exports = { getDailyChallenge, getBattles, getChallengeById };
