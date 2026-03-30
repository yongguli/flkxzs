// Supabase客户端初始化
// 使用全局的 window.supabase（从CDN加载）

// 获取配置
function getSupabaseConfig() {
    return {
        url: 'https://dpwigzgsmwhlsdwyxyvo.supabase.co',
        anonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRwd2lnemdzbXdobHNkd3l4eXZvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQ1NjY1MDQsImV4cCI6MjA5MDE0MjUwNH0.dnSHS6Vm6lnkU6Omp6tKTG2RPxTaTbEc5Kz5cGMvsfo'
    };
}

const { url, anonKey } = getSupabaseConfig();

// 创建Supabase客户端
const supabase = window.supabase ? window.supabase.createClient(url, anonKey) : null;

// 通用数据库操作函数
const db = {
    // 患者表操作
    patients: {
        // 获取所有患者
        async getAll() {
            if (!supabase) {
                console.error('Supabase客户端未初始化');
                return [];
            }
            try {
                const { data, error } = await supabase
                    .from('patients')
                    .select('*')
                    .order('created_at', { ascending: false });
                
                if (error) throw error;
                return data;
            } catch (error) {
                // 如果created_at列不存在，不使用order by
                console.warn('使用created_at排序失败，尝试不排序:', error.message);
                try {
                    const { data, error: noOrderError } = await supabase
                        .from('patients')
                        .select('*');
                    
                    if (noOrderError) throw noOrderError;
                    return data;
                } catch (noOrderError) {
                    console.error('获取患者失败:', noOrderError.message);
                    return [];
                }
            }
        },
        
        // 根据ID获取患者
        async getById(id) {
            if (!supabase) {
                console.error('Supabase客户端未初始化');
                return null;
            }
            try {
                const { data, error } = await supabase
                    .from('patients')
                    .select('*')
                    .eq('id', id);
                
                if (error) throw error;
                return data.length > 0 ? data[0] : null;
            } catch (error) {
                console.error('获取患者失败:', error.message);
                return null;
            }
        },
        
        // 根据手机号获取患者
        async getByPhone(phone) {
            if (!supabase) {
                console.error('Supabase客户端未初始化');
                return null;
            }
            try {
                const { data, error } = await supabase
                    .from('patients')
                    .select('*')
                    .eq('phone', phone);
                
                if (error) throw error;
                return data.length > 0 ? data[0] : null;
            } catch (error) {
                console.error('获取患者失败:', error.message);
                return null;
            }
        },
        
        // 创建患者
        async create(patient) {
            if (!supabase) {
                console.error('Supabase客户端未初始化');
                throw new Error('Supabase客户端未初始化');
            }
            try {
                const { data, error } = await supabase
                    .from('patients')
                    .insert([patient])
                    .select()
                    .single();
                
                if (error) throw error;
                return data;
            } catch (error) {
                console.error('创建患者失败:', error.message);
                throw error;
            }
        },
        
        // 更新患者
        async update(id, updates) {
            if (!supabase) {
                console.error('Supabase客户端未初始化');
                throw new Error('Supabase客户端未初始化');
            }
            try {
                const { data, error } = await supabase
                    .from('patients')
                    .update(updates)
                    .eq('id', id)
                    .select()
                    .single();
                
                if (error) throw error;
                return data;
            } catch (error) {
                console.error('更新患者失败:', error.message);
                throw error;
            }
        },
        
        // 删除患者
        async delete(id) {
            if (!supabase) {
                console.error('Supabase客户端未初始化');
                throw new Error('Supabase客户端未初始化');
            }
            try {
                const { error } = await supabase
                    .from('patients')
                    .delete()
                    .eq('id', id);
                
                if (error) throw error;
            } catch (error) {
                console.error('删除患者失败:', error.message);
                throw error;
            }
        }
    },
    
    // 治疗计划表操作
    plans: {
        async getAll() {
            try {
                const { data, error } = await supabase
                    .from('plans')
                    .select('*')
                    .order('created_at', { ascending: false });
                
                if (error) throw error;
                return data;
            } catch (error) {
                // 如果created_at列不存在，不使用order by
                console.warn('使用created_at排序失败，尝试不排序:', error.message);
                const { data, error: noOrderError } = await supabase
                    .from('plans')
                    .select('*');
                
                if (noOrderError) throw noOrderError;
                return data;
            }
        },
        
        async getById(id) {
            const { data, error } = await supabase
                .from('plans')
                .select('*')
                .eq('id', id);
            
            if (error) throw error;
            return data.length > 0 ? data[0] : null;
        },
        
        async getByPatientId(patientId) {
            try {
                const { data, error } = await supabase
                    .from('plans')
                    .select('*')
                    .eq('patientId', patientId)
                    .order('created_at', { ascending: false });
                
                if (error) {
                    console.warn('使用patientId查询失败，尝试其他方式:', error.message);
                    const { data: data2, error: error2 } = await supabase
                        .from('plans')
                        .select('*')
                        .eq('"patientId"', patientId);
                    
                    if (error2) throw error2;
                    return data2;
                }
                return data;
            } catch (error) {
                console.error('查询计划失败:', error.message);
                return [];
            }
        },
        
        async create(plan) {
            const { data, error } = await supabase
                .from('plans')
                .insert([plan])
                .select()
                .single();
            
            if (error) throw error;
            return data;
        },
        
        async update(id, updates) {
            const { data, error } = await supabase
                .from('plans')
                .update(updates)
                .eq('id', id)
                .select()
                .single();
            
            if (error) throw error;
            return data;
        }
    },
    
    // 排程表操作
    schedules: {
        async getAll() {
            try {
                const { data, error } = await supabase
                    .from('schedules')
                    .select('*')
                    .order('created_at', { ascending: false });
                
                if (error) throw error;
                return data;
            } catch (error) {
                // 如果created_at列不存在，不使用order by
                console.warn('使用created_at排序失败，尝试不排序:', error.message);
                const { data, error: noOrderError } = await supabase
                    .from('schedules')
                    .select('*');
                
                if (noOrderError) throw noOrderError;
                return data;
            }
        },
        
        async getById(id) {
            const { data, error } = await supabase
                .from('schedules')
                .select('*')
                .eq('id', id);
            
            if (error) throw error;
            return data.length > 0 ? data[0] : null;
        },
        
        async getByPatientId(patientId) {
            const { data, error } = await supabase
                .from('schedules')
                .select('*')
                .eq('"patientId"', patientId);
            
            if (error) throw error;
            return data.length > 0 ? data[0] : null;
        },
        
        async create(schedule) {
            const { data, error } = await supabase
                .from('schedules')
                .insert([schedule])
                .select()
                .single();
            
            if (error) throw error;
            return data;
        },
        
        async update(id, updates) {
            const { data, error } = await supabase
                .from('schedules')
                .update(updates)
                .eq('id', id)
                .select()
                .single();
            
            if (error) throw error;
            return data;
        }
    },
    
    // 治疗通知表操作
    communications: {
        async getAll() {
            try {
                const { data, error } = await supabase
                    .from('communications')
                    .select('*')
                    .order('created_at', { ascending: false });
                
                if (error) throw error;
                return data;
            } catch (error) {
                // 如果created_at列不存在，不使用order by
                console.warn('使用created_at排序失败，尝试不排序:', error.message);
                const { data, error: noOrderError } = await supabase
                    .from('communications')
                    .select('*');
                
                if (noOrderError) throw noOrderError;
                return data;
            }
        },
        
        async getById(id) {
            const { data, error } = await supabase
                .from('communications')
                .select('*')
                .eq('id', id);
            
            if (error) throw error;
            return data.length > 0 ? data[0] : null;
        },
        
        async getByPatientId(patientId) {
            const { data, error } = await supabase
                .from('communications')
                .select('*')
                .eq('"patientId"', patientId)
                .order('created_at', { ascending: false });
            
            if (error) throw error;
            return data;
        },
        
        async create(communication) {
            const { data, error } = await supabase
                .from('communications')
                .insert([communication])
                .select()
                .single();
            
            if (error) throw error;
            return data;
        },
        
        async update(id, updates) {
            const { data, error } = await supabase
                .from('communications')
                .update(updates)
                .eq('id', id)
                .select()
                .single();
            
            if (error) throw error;
            return data;
        }
    },
    
    treatments: {
        async getAll() {
            try {
                const { data, error } = await supabase
                    .from('treatments')
                    .select('*')
                    .order('created_at', { ascending: false });
                
                if (error) throw error;
                return data;
            } catch (error) {
                console.warn('加载治疗记录失败:', error.message);
                const { data, error: error2 } = await supabase
                    .from('treatments')
                    .select('*');
                
                if (error2) throw error2;
                return data || [];
            }
        },
        
        async getById(id) {
            const { data, error } = await supabase
                .from('treatments')
                .select('*')
                .eq('id', id);
            
            if (error) throw error;
            return data.length > 0 ? data[0] : null;
        },
        
        async create(treatment) {
            const { data, error } = await supabase
                .from('treatments')
                .insert([treatment])
                .select()
                .single();
            
            if (error) throw error;
            return data;
        },
        
        async update(id, updates) {
            const { data, error } = await supabase
                .from('treatments')
                .update(updates)
                .eq('id', id)
                .select()
                .single();
            
            if (error) throw error;
            return data;
        }
    },
    
    payments: {
        async getAll() {
            try {
                const { data, error } = await supabase
                    .from('payments')
                    .select('*')
                    .order('created_at', { ascending: false });
                
                if (error) throw error;
                return data;
            } catch (error) {
                console.warn('加载收费记录失败:', error.message);
                const { data, error: error2 } = await supabase
                    .from('payments')
                    .select('*');
                
                if (error2) throw error2;
                return data || [];
            }
        },
        
        async getById(id) {
            const { data, error } = await supabase
                .from('payments')
                .select('*')
                .eq('id', id);
            
            if (error) throw error;
            return data.length > 0 ? data[0] : null;
        },
        
        async create(payment) {
            const { data, error } = await supabase
                .from('payments')
                .insert([payment])
                .select()
                .single();
            
            if (error) throw error;
            return data;
        },
        
        async update(id, updates) {
            const { data, error } = await supabase
                .from('payments')
                .update(updates)
                .eq('id', id)
                .select()
                .single();
            
            if (error) throw error;
            return data;
        }
    },
    
    users: {
        async getAll() {
            try {
                const { data, error } = await supabase
                    .from('users')
                    .select('*')
                    .order('created_at', { ascending: false });
                
                if (error) throw error;
                return data;
            } catch (error) {
                console.warn('加载用户失败:', error.message);
                const { data, error: error2 } = await supabase
                    .from('users')
                    .select('*');
                
                if (error2) throw error2;
                return data || [];
            }
        },
        
        async getById(id) {
            const { data, error } = await supabase
                .from('users')
                .select('*')
                .eq('id', id);
            
            if (error) throw error;
            return data.length > 0 ? data[0] : null;
        },
        
        async getByUsername(username) {
            const { data, error } = await supabase
                .from('users')
                .select('*')
                .eq('username', username);
            
            if (error) throw error;
            return data.length > 0 ? data[0] : null;
        },
        
        async create(user) {
            const { data, error } = await supabase
                .from('users')
                .insert([user])
                .select()
                .single();
            
            if (error) throw error;
            return data;
        },
        
        async update(id, updates) {
            const { data, error } = await supabase
                .from('users')
                .update(updates)
                .eq('id', id)
                .select()
                .single();
            
            if (error) throw error;
            return data;
        },
        
        async delete(id) {
            const { error } = await supabase
                .from('users')
                .delete()
                .eq('id', id);
            
            if (error) throw error;
        }
    }
};

// 实时订阅
const realtime = {
    // 订阅患者变化
    subscribePatients(callback) {
        return supabase
            .channel('patients-changes')
            .on('postgres_changes', { event: '*', schema: 'public', table: 'patients' }, callback)
            .subscribe();
    },
    
    subscribeCommunications(callback) {
        return supabase
            .channel('communications-changes')
            .on('postgres_changes', { event: '*', schema: 'public', table: 'communications' }, callback)
            .subscribe();
    }
};

// 清理重复记录的函数
const cleanup = {
        async removeDuplicatePlans() {
            if (!supabase) {
                console.error('Supabase客户端未初始化');
                return { success: false, message: 'Supabase客户端未初始化' };
            }
            
            try {
                const { data: allPlans, error } = await supabase
                    .from('plans')
                    .select('*');
                
                if (error) throw error;
                
                const patientPlanMap = new Map();
                const duplicateIds = [];
                
                allPlans.forEach(plan => {
                    const key = `${plan.patientId}_${plan.status}`;
                    if (patientPlanMap.has(key)) {
                        duplicateIds.push(plan.id);
                    } else {
                        patientPlanMap.set(key, plan.id);
                    }
                });
                
                if (duplicateIds.length === 0) {
                    return { success: true, message: '没有发现重复计划', deleted: 0 };
                }
                
                const { error: deleteError } = await supabase
                    .from('plans')
                    .delete()
                    .in('id', duplicateIds);
                
                if (deleteError) throw deleteError;
                
                return { 
                    success: true, 
                    message: `已删除 ${duplicateIds.length} 条重复计划`,
                    deleted: duplicateIds.length,
                    ids: duplicateIds
                };
            } catch (error) {
                console.error('清理重复计划失败:', error.message);
                return { success: false, message: error.message };
            }
        },
        
        async removeDuplicatePatients() {
            if (!supabase) {
                console.error('Supabase客户端未初始化');
                return { success: false, message: 'Supabase客户端未初始化' };
            }
            
            try {
                const { data: allPatients, error } = await supabase
                    .from('patients')
                    .select('*');
                
                if (error) throw error;
                
                const patientMap = new Map();
                const duplicateIds = [];
                
                allPatients.forEach(patient => {
                    const key = `${patient.name}_${patient.phone || ''}_${patient.age || ''}_${patient.bodyPart || patient.bodypart || ''}`;
                    if (patientMap.has(key)) {
                        duplicateIds.push(patient.id);
                    } else {
                        patientMap.set(key, patient.id);
                    }
                });
                
                if (duplicateIds.length === 0) {
                    return { success: true, message: '没有发现重复患者', deleted: 0 };
                }
                
                const { error: deleteError } = await supabase
                    .from('patients')
                    .delete()
                    .in('id', duplicateIds);
                
                if (deleteError) throw deleteError;
                
                return { 
                    success: true, 
                    message: `已删除 ${duplicateIds.length} 条重复患者`,
                    deleted: duplicateIds.length,
                    ids: duplicateIds
                };
            } catch (error) {
                console.error('清理重复患者失败:', error.message);
                return { success: false, message: error.message };
            }
        }
};

window.supabase = supabase;
window.db = db;
window.realtime = realtime;
window.cleanup = cleanup;