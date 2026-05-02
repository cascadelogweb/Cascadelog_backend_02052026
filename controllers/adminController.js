const supabase = require("../Config/supabase");

const calculateStreak = (timestamps) => {
  if (!timestamps || timestamps.length === 0) return 0;
  
  const dates = [...new Set(timestamps.map(t => new Date(t).toDateString()))]
    .map(d => new Date(d))
    .sort((a, b) => b - a);

  let streak = 0;
  let today = new Date();
  today.setHours(0,0,0,0);
  
  let lastAppActivity = dates[0];
  lastAppActivity.setHours(0,0,0,0);
  
  const diffInDays = Math.floor((today - lastAppActivity) / (1000 * 60 * 60 * 24));
  if (diffInDays > 1) return 0; 

  streak = 1;
  for (let i = 1; i < dates.length; i++) {
    const d1 = new Date(dates[i-1]); d1.setHours(0,0,0,0);
    const d2 = new Date(dates[i]);   d2.setHours(0,0,0,0);
    const gap = Math.round((d1 - d2) / (1000 * 60 * 60 * 24));
    if (gap === 1) streak++;
    else if (gap === 0) continue;
    else break;
  }
  return streak;
};

const getAllUsers = async (req, res) => {
  try {
    const { data: profileData, error: profileError } = await supabase
      .from("users_profile")
      .select("*");
    
    if (profileError) throw profileError;
    const profiles = profileData || [];

    const { data: statsData, error: statsError } = await supabase
      .from("user_submissions")
      .select("user_id, created_at");

    if (statsError) throw statsError;
    const stats = statsData || [];

    const userData = profiles.map(profile => {
      const userStats = stats.filter(s => s.user_id === profile.id);
      const streak = calculateStreak(userStats.map(s => s.created_at));
      
      const lastActivity = userStats.length > 0 
        ? userStats.sort((a,b) => new Date(b.created_at) - new Date(a.created_at))[0].created_at 
        : profile.created_at;

      return {
        ...profile,
        streak,
        upload_count: userStats.length,
        last_activity: lastActivity
      };
    });

    res.json(userData);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// --- NEW: CREATE ADMIN CONTENT FROM PLAYGROUND ---
const createAdminContent = async (req, res) => {
  try {
    const { title, description, instruction, role, created_at } = req.body;
    const files = req.files;
    const userId = req.user.id;

    // Helper: Upload to task_files bucket
    const uploadToAdminBucket = async (fileArray, fileType) => {
      if (!fileArray || fileArray.length === 0) return null;
      console.log(`[DEBUG ADMIN] Attempting upload to bucket: task_files`);
      const file = fileArray[0];
      const filePath = `admin_content/${userId}/${Date.now()}_${fileType}.txt`;

      const { error } = await supabase.storage
        .from("task_files")
        .upload(filePath, file.buffer, {
          contentType: "text/plain",
          upsert: true,
        });

      if (error) throw error;
      
      const { data } = supabase.storage
        .from("task_files")
        .getPublicUrl(filePath);
      return data.publicUrl;
    };

    const htmlUrl = await uploadToAdminBucket(files?.html, "html");
    const cssUrl = await uploadToAdminBucket(files?.css, "css");

    const { data, error } = await supabase
      .from("admin_uploads")
      .insert([{
        user_id: userId,
        title,
        description,
        html_code: htmlUrl,
        css_code: cssUrl,
        role,
        created_at: created_at || new Date(),
        visibility: true
      }])
      .select();

    if (error) throw error;
    res.json({ message: "Content published successfully", data });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

const deleteUser = async (req, res) => {
  try {
    const { id } = req.params;
    await supabase.from("users_profile").delete().eq("id", id);
    res.json({ message: "User wiped from platform" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

const getGlobalActivity = async (req, res) => {
  try {
    const { type } = req.query; 
    let tableName;
    let categoryFilter = null;

    if (type === 'dailyTasks') {
      tableName = 'user_submissions';
      categoryFilter = 'DA';
    } else if (type === 'cssBattles') {
      tableName = 'user_submissions';
      categoryFilter = 'CB';
    } else if (type === 'adminUploads') {
      tableName = 'admin_uploads';
    } else {
      tableName = 'user_submissions';
    }

    let query = supabase.from(tableName).select("*");
    
    // Only join profile for user-submitted content
    if (tableName !== 'admin_uploads') {
      query = supabase.from(tableName).select(`*, users_profile (full_name, email, status)`);
    }

    if (categoryFilter) {
      query = query.eq("category", categoryFilter);
    }

    const { data, error } = await query
      .order("created_at", { ascending: false })
      .limit(100);

    if (error) {
      console.error(`[SUPABASE ERROR] table ${tableName}:`, error);
      throw error;
    }
    
    if (data && data.length > 0) {
      console.log(`[DEBUG ADMIN] First record keys for ${tableName}:`, Object.keys(data[0]));
    }
    
    // Normalize mapping and pre-fetch content for admin_uploads
    const processedData = await Promise.all((data || []).map(async (row) => {
      if (tableName === 'admin_uploads') {
        let htmlContent = "";
        let cssContent = "";
        
        try {
          if (row.html_code) {
            const hRes = await fetch(row.html_code).catch(e => null);
            if (hRes && hRes.ok) htmlContent = await hRes.text();
          }
          if (row.css_code) {
            const cRes = await fetch(row.css_code).catch(e => null);
            if (cRes && cRes.ok) cssContent = await cRes.text();
          }
        } catch (e) {
          console.error(`[ADMIN ERROR] Failed to pre-fetch content for record ${row.id}:`, e.message);
        }

        return {
          ...row,
          activity_source: tableName,
          battle_name: row.title,
          html_file: row.html_code,
          css_file: row.css_code,
          htmlContent,
          cssContent
        };
      }
      return { ...row, activity_source: tableName };
    }));

    console.log(`[DEBUG ADMIN] Sending ${processedData.length} records for ${tableName}`);
    res.json(processedData);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

const updateActivity = async (req, res) => {
  try {
    const { id } = req.params;
    const { type, title, battle_name, description, html_file, css_file, js_file, created_at } = req.body;
    const files = req.files;
    
    let tableName;
    if (type === 'dailyTasks' || type === 'cssBattles') tableName = 'user_submissions';
    else if (type === 'adminUploads') tableName = 'admin_uploads';
    else tableName = 'user_submissions';
    
    const { data: record } = await supabase.from(tableName).select("user_id").eq("id", id).single();
    if (!record) throw new Error("Record not found");

    const updateData = {};
    if (created_at) updateData.created_at = created_at;
    const finalTitle = title || battle_name;

    if (tableName === 'admin_uploads') {
      if (finalTitle) updateData.title = finalTitle;
      if (description) updateData.description = description;
    } else {
      // For user_submissions, we don't have a description field in the user's pic
      if (description) updateData.description = description; // Keep if user adds it later, but pic showed none
    }

    const uploadToBucket = async (fileArray, fileType) => {
      if (!fileArray || fileArray.length === 0) return null;
      const file = fileArray[0];
      const filePath = `admin_edits/${record.user_id}/${Date.now()}_${fileType}.txt`;
      await supabase.storage.from("task_files").upload(filePath, file.buffer, { contentType: "text/plain", upsert: true });
      const { data } = supabase.storage.from("task_files").getPublicUrl(filePath);
      return data.publicUrl;
    };

    if (files?.html) {
      const url = await uploadToBucket(files.html, "html");
      if (tableName === 'admin_uploads') updateData.html_code = url;
      else updateData.html_file = url;
    }
    if (files?.css) {
      const url = await uploadToBucket(files.css, "css");
      if (tableName === 'admin_uploads') updateData.css_code = url;
      else updateData.css_file = url;
    }
    if (files?.js) updateData.js_file = await uploadToBucket(files.js, "js");

    const { data, error } = await supabase.from(tableName).update(updateData).eq("id", id).select();
    if (error) throw error;
    res.json({ message: "Content updated successfully", data });
  } catch (err) {
    console.error("[ADMIN UPDATE ERROR]:", err.message);
    res.status(500).json({ error: err.message });
  }
};

const toggleUserBlock = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;
    const { data, error } = await supabase.from("users_profile").update({ status }).eq("id", id).select();
    if (error) throw error;
    res.json({ message: "User status updated", data });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

const deleteActivity = async (req, res) => {
  try {
    const { id } = req.params;
    const { type } = req.query; 
    let tableName;
    if (type === 'dailyTasks' || type === 'cssBattles') tableName = 'user_submissions';
    else if (type === 'adminUploads') tableName = 'admin_uploads';
    else tableName = 'user_submissions';
    const { error } = await supabase.from(tableName).delete().eq("id", id);
    if (error) throw error;
    res.json({ message: "Deletion successful" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

const toggleActivityVisibility = async (req, res) => {
  try {
    const { id } = req.params;
    const { type, visibility } = req.body;
    let tableName;
    if (type === 'dailyTasks' || type === 'cssBattles') tableName = 'user_submissions';
    else if (type === 'adminUploads') tableName = 'admin_uploads';
    else tableName = 'user_submissions';
    const { data, error } = await supabase.from(tableName).update({ visibility }).eq("id", id).select();
    if (error) throw error;
    res.json({ message: `Visibility updated`, data });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

module.exports = { getAllUsers, deleteUser, getGlobalActivity, updateActivity, deleteActivity, toggleUserBlock, toggleActivityVisibility, createAdminContent };