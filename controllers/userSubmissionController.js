const supabase = require("../Config/supabase");

const submitUserSolution = async (req, res) => {
  try {
    const { taskId, category, score, percent } = req.body;
    const files = req.files;
    const userId = req.user.id;

    // Helper: Upload to 'task_files' bucket
    const uploadToBucket = async (fileArray, fileType) => {
      if (!fileArray || fileArray.length === 0) return null;
      const file = fileArray[0];
      const filePath = `submissions/${category}/${userId}/${Date.now()}_${fileType}.txt`;
      const bucketName = "task_files";

      const { error } = await supabase.storage
        .from(bucketName)
        .upload(filePath, file.buffer, {
          contentType: "text/plain",
          upsert: true,
        });

      if (error) throw new Error(`Failed to upload ${fileType} to storage.`);

      const { data } = supabase.storage
        .from(bucketName)
        .getPublicUrl(filePath);
      return data.publicUrl;
    };

    // Upload content files
    const htmlUrl = files?.html ? await uploadToBucket(files.html, "html") : null;
    const cssUrl = files?.css ? await uploadToBucket(files.css, "css") : null;
    const jsUrl = files?.js ? await uploadToBucket(files.js, "js") : null;

    const submissionData = {
      user_id: userId,
      task_id: taskId,
      category: category, // 'DA' or 'CB'
      score: parseInt(score) || 0,
      percent: parseFloat(percent) || 0,
      html_file: htmlUrl,
      css_file: cssUrl,
      js_file: jsUrl,
      visibility: true,
      created_at: new Date()
    };

    // Insert into the new consolidated table
    const { data, error } = await supabase
      .from("user_submissions")
      .insert([submissionData])
      .select()
      .single();

    if (error) throw error;

    res.json({
      message: "Solution successfully logged to the master archive.",
      data: data
    });
  } catch (err) {
    console.error("Master Submission Error:", err.message);
    res.status(500).json({ error: err.message });
  }
};

const getUserSubmissions = async (req, res) => {
  try {
    const userId = req.user.id;
    const { category } = req.query; // Optional filter

    let query = supabase
      .from("user_submissions")
      .select(`
        *,
        admin_uploads (title, description)
      `)
      .eq("user_id", userId)
      .order("created_at", { ascending: false });

    if (category) {
      query = query.eq("category", category);
    }

    const { data, error } = await query;
    if (error) throw error;

    res.json(data || []);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

const getUserStats = async (req, res) => {
  try {
    const userId = req.params.userId || req.user?.id; // Allow fetching other users' stats for shareable profiles

    if (!userId) {
      return res.status(400).json({ error: "User ID required" });
    }

    const { data: submissions, error } = await supabase
      .from("user_submissions")
      .select("score, task_id, category, percent")
      .eq("user_id", userId);

    if (error) throw error;

    const daSubmissions = submissions.filter(s => s.category === 'DA');
    const daTasksCount = new Set(daSubmissions.map(s => s.task_id)).size;
    
    // As per user request: Each Daily Activity task is 600 points
    const totalPoints = daTasksCount * 600;
    const totalAttempts = submissions.length;
    const completedTasks = new Set(submissions.map(s => s.task_id)).size;

    // Calculate Average Percentage
    const avgPercent = submissions.length > 0 
      ? (submissions.reduce((sum, s) => sum + (parseFloat(s.percent) || 0), 0) / submissions.length).toFixed(1)
      : 0;

    res.json({
      totalPoints,
      totalAttempts,
      completedTasks,
      daTasksCount,
      avgPercent,
      tier: totalPoints > 5000 ? "Grandmaster" : totalPoints > 2000 ? "Elite" : "Novice"
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

module.exports = {
  submitUserSolution,
  getUserSubmissions,
  getUserStats
};
