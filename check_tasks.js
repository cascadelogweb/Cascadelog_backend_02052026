const supabase = require("./Config/supabase");

async function checkTasks() {
    try {
        const { data, error } = await supabase
            .from("admin_uploads")
            .select("*")
            .limit(10);
        
        if (error) throw error;
        console.log("LAST 10 ADMIN UPLOADS:");
        data.forEach(task => {
            console.log(`ID: ${task.id}, Title: ${task.title}, Role: '${task.role}', Visibility: ${task.visibility}, CreatedAt: ${task.created_at}`);
        });
    } catch (err) {
        console.error("Error checking tasks:", err.message);
    }
}

checkTasks();
