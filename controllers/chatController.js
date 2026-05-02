const supabase = require('../Config/supabase');

// 1. GET MESSAGES (Private or Global)
exports.getMessages = async (req, res) => {
    try {
        const { receiverId, isGlobal } = req.query;
        const senderId = req.user.id;

        // Fetch messages without joining (avoids PostgREST FK issues with auth schema)
        let query = supabase
            .from('laboratory_chats')
            .select('*')
            .order('created_at', { ascending: true });

        if (isGlobal === 'true') {
            query = query.eq('is_global', true);
        } else if (receiverId) {
            query = query.or(`and(sender_id.eq.${senderId},receiver_id.eq.${receiverId}),and(sender_id.eq.${receiverId},receiver_id.eq.${senderId})`)
                         .eq('is_global', false);
        } else {
            return res.status(400).json({ error: "Specify receiverId or isGlobal" });
        }

        const { data: messages, error } = await query;
        if (error) throw error;

        // --- MANUAL JOIN: Fetch profiles for all distinct senders ---
        const senderIds = [...new Set(messages.map(m => m.sender_id))];
        if (senderIds.length > 0) {
            const { data: profiles } = await supabase
                .from('users_profile')
                .select('id, full_name, profile_pic')
                .in('id', senderIds);
            
            const profileMap = profiles?.reduce((acc, p) => ({ ...acc, [p.id]: p }), {}) || {};
            
            // Map profiles back to messages
            const enriched = messages.map(m => ({
                ...m,
                sender: profileMap[m.sender_id] || { full_name: 'Unknown User' }
            }));
            return res.status(200).json(enriched);
        }

        res.status(200).json(messages);
    } catch (err) {
        console.error("Fetch Messages Error:", err);
        res.status(500).json({ error: "Failed to fetch messages" });
    }
};

// 2. SEND MESSAGE
exports.sendMessage = async (req, res) => {
    try {
        const { content, receiverId, isGlobal, mediaUrl, mediaType } = req.body;
        const senderId = req.user.id;

        const { data, error } = await supabase
            .from('laboratory_chats')
            .insert([{
                sender_id: senderId,
                receiver_id: isGlobal ? null : receiverId,
                content: content || '',
                media_url: mediaUrl || null,
                media_type: mediaType || 'none',
                is_global: !!isGlobal,
                created_at: new Date().toISOString()
            }])
            .select();

        if (error) {
            console.error("DB Insert Error Details:", error);
            throw error;
        }
        
        if (!data || data.length === 0) {
            throw new Error("No data returned after insert");
        }

        res.status(201).json(data[0]);
    } catch (err) {
        console.error("Send Message Detailed Error:", err.message, err.details || "");
        res.status(500).json({ error: "Failed to broadcast message", details: err.message });
    }
};

// 3. EDIT MESSAGE
exports.editMessage = async (req, res) => {
    try {
        const { messageId, newContent } = req.body;
        const userId = req.user.id;

        // Verify ownership
        const { data: existing } = await supabase
            .from('laboratory_chats')
            .select('sender_id')
            .eq('id', messageId)
            .single();

        if (!existing || existing.sender_id !== userId) {
            return res.status(403).json({ error: "Unauthorized to edit this transmission" });
        }

        const { data, error } = await supabase
            .from('laboratory_chats')
            .update({ content: newContent, is_edited: true, updated_at: new Date().toISOString() })
            .eq('id', messageId)
            .select();

        if (error) throw error;
        res.status(200).json(data[0]);
    } catch (err) {
        res.status(500).json({ error: "Edit failed" });
    }
};

// 4. ADMIN: REDACT/BLOCK MESSAGE
exports.adminRedact = async (req, res) => {
    try {
        const { messageId } = req.body;
        
        // Role check (assumed handled by middleware, but extra check here)
        if (req.user.role !== 'admin') {
            return res.status(403).json({ error: "High-level clearance required" });
        }

        const { data, error } = await supabase
            .from('laboratory_chats')
            .update({ 
                content: "[REDACTED BY ADMINISTRATOR]", 
                media_url: null, 
                admin_blocked: true 
            })
            .eq('id', messageId)
            .select();

        if (error) throw error;
        res.status(200).json(data[0]);
    } catch (err) {
        res.status(500).json({ error: "Redaction failed" });
    }
};
