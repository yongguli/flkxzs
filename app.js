class RadiotherapySystem {
    constructor() {
        this.patients = [];
        this.plans = [];
        this.treatmentRecords = [];
        this.paymentRecords = [];
        this.communicationRecords = [];
        this.schedules = [];
        this.users = [];
        this.currentRole = null;
        this.currentPatientId = null;
        this.currentPlanId = null;
    }

    async init() {
        // 检查是否配置了Supabase
        const supabaseConfigured = await this.checkSupabaseConfigured();
        
        if (supabaseConfigured) {
            console.log('使用Supabase数据库');
            await this.loadFromSupabase();
        } else {
            console.log('使用本地存储');
            this.loadFromStorage();
            this.addSampleData();
        }
        
        // 确保管理员账户存在
        this.ensureAdminUser();
        
        this.setupEventListeners();
    }
    
    async ensureAdminUser() {
        const adminUser = this.users.find(u => u.role === 'admin');
        if (!adminUser) {
            const defaultAdmin = {
                id: this.generateId('U'),
                username: 'admin',
                password: '159357280e',
                role: 'admin',
                first_login: false,
                created_at: new Date().toISOString()
            };
            
            this.users.push(defaultAdmin);
            this.quickSave(['users']);
            
            try {
                const db = window.db;
                if (db && db.users) {
                    await db.users.create(defaultAdmin);
                    console.log('默认管理员账户已创建');
                }
            } catch (err) {
                console.error('创建管理员账户失败:', err);
            }
        }
    }

    checkSupabaseConfigured() {
        try {
            // 直接检查配置
            return true; // 已经配置好了
        } catch (error) {
            console.log('Supabase配置检查失败:', error);
            return false;
        }
    }

    async loadFromSupabase() {
        try {
            const db = window.db;
            
            console.log('开始从Supabase加载数据...');
            
            const [patients, plans, schedules, communications, treatmentRecords, paymentRecords, users] = await Promise.all([
                db.patients.getAll().catch(e => {
                    console.error('加载患者失败:', e);
                    return [];
                }),
                db.plans.getAll().catch(e => {
                    console.error('加载计划失败:', e);
                    return [];
                }),
                db.schedules.getAll().catch(e => {
                    console.error('加载排程失败:', e);
                    return [];
                }),
                db.communications.getAll().catch(e => {
                    console.error('加载通知失败:', e);
                    return [];
                }),
                db.treatments ? db.treatments.getAll().catch(e => {
                    console.error('加载治疗记录失败:', e);
                    return [];
                }) : Promise.resolve([]),
                db.payments ? db.payments.getAll().catch(e => {
                    console.error('加载收费记录失败:', e);
                    return [];
                }) : Promise.resolve([]),
                db.users ? db.users.getAll().catch(e => {
                    console.error('加载用户失败:', e);
                    return [];
                }) : Promise.resolve([])
            ]);
            
            this.patients = (patients || []).map(p => {
                // 确保手机号是字符串格式
                if (p.phone !== undefined && p.phone !== null) {
                    p.phone = String(p.phone).trim();
                }
                if (typeof p.targetArea === 'string') {
                    try {
                        p.targetArea = JSON.parse(p.targetArea);
                    } catch (e) {
                        console.warn('解析targetArea失败:', e);
                    }
                }
                // 处理验证相关字段
                if (p.verificationcount !== undefined) {
                    p.verificationCount = p.verificationcount;
                }
                if (p.verificationhistory && typeof p.verificationhistory === 'string') {
                    try {
                        p.verificationHistory = JSON.parse(p.verificationhistory);
                    } catch (e) {
                        console.warn('解析verificationHistory失败:', e);
                    }
                }
                return p;
            });
            
            // 去重：按姓名+手机号+年龄+部位组合去重，保留最新的记录
            const uniquePatients = [];
            const patientKeys = new Set();
            this.patients.forEach(p => {
                const key = `${p.name}_${p.phone || ''}_${p.age || ''}_${p.bodyPart || p.bodypart || ''}`;
                if (!patientKeys.has(key)) {
                    patientKeys.add(key);
                    uniquePatients.push(p);
                }
            });
            this.patients = uniquePatients;
            
            this.plans = (plans || []).map(pl => {
                if (typeof pl.targetArea === 'string') {
                    try {
                        pl.targetArea = JSON.parse(pl.targetArea);
                    } catch (e) {
                        console.warn('解析plan.targetArea失败:', e);
                    }
                }
                if (pl.patientid && !pl.patientId) {
                    pl.patientId = pl.patientid;
                }
                return pl;
            });
            
            const uniquePlans = [];
            const planIds = new Set();
            this.plans.forEach(pl => {
                if (!planIds.has(pl.id)) {
                    planIds.add(pl.id);
                    uniquePlans.push(pl);
                }
            });
            this.plans = uniquePlans;
            
            this.schedules = (schedules || []).map(s => {
                if (s.patientid && !s.patientId) {
                    s.patientId = s.patientid;
                }
                if (s.planid && !s.planId) {
                    s.planId = s.planid;
                }
                if (s.completedfractions !== undefined && s.completedFractions === undefined) {
                    s.completedFractions = s.completedfractions;
                }
                if (s.totalfractions !== undefined && s.totalFractions === undefined) {
                    s.totalFractions = s.totalfractions;
                }
                if (s.startdate && !s.startDate) {
                    s.startDate = s.startdate;
                }
                if (s.creationdate && !s.creationDate) {
                    s.creationDate = s.creationdate;
                }
                return s;
            });
            this.communicationRecords = (communications || []).map(c => {
                if (c.patientid && !c.patientId) {
                    c.patientId = c.patientid;
                }
                return c;
            });
            this.treatmentRecords = (treatmentRecords || []).map(tr => {
                if (tr.patientid && !tr.patientId) {
                    tr.patientId = tr.patientid;
                }
                if (tr.planid && !tr.planId) {
                    tr.planId = tr.planid;
                }
                if (tr.scheduleid && !tr.scheduleId) {
                    tr.scheduleId = tr.scheduleid;
                }
                if (tr.treatmentdate && !tr.treatmentDate) {
                    tr.treatmentDate = tr.treatmentdate;
                }
                if (tr.treatmenttime && !tr.treatmentTime) {
                    tr.treatmentTime = tr.treatmenttime;
                }
                if (tr.fractionnumber && !tr.fractionNumber) {
                    tr.fractionNumber = tr.fractionnumber;
                }
                return tr;
            });
            this.paymentRecords = (paymentRecords || []).map(pay => {
                if (pay.patientid && !pay.patientId) {
                    pay.patientId = pay.patientid;
                }
                if (pay.paymentmethod && !pay.paymentMethod) {
                    pay.paymentMethod = pay.paymentmethod;
                }
                if (pay.paymentdate && !pay.paymentDate) {
                    pay.paymentDate = pay.paymentdate;
                }
                return pay;
            });
            this.users = (users || []).map(u => {
                if (u.first_login === undefined) {
                    u.first_login = true;
                }
                return u;
            });
            
            console.log('从Supabase加载数据成功');
            console.log('患者数量:', this.patients.length);
            console.log('计划数量:', this.plans.length);
            console.log('排程数量:', this.schedules.length);
            console.log('通知数量:', this.communicationRecords.length);
            
            this.cleanExpiredMessages();
            
            return true;
        } catch (error) {
            console.error('从Supabase加载数据失败:', error);
            console.log('降级到本地存储');
            this.loadFromStorage();
            this.addSampleData();
            return false;
        }
    }

    async loadFromCloud() {
        return this.loadFromSupabase();
    }

    loadFromStorage() {
        const storedPatients = localStorage.getItem('radiotherapy_patients');
        const storedPlans = localStorage.getItem('radiotherapy_plans');
        const storedTreatmentRecords = localStorage.getItem('radiotherapy_treatmentRecords');
        const storedPaymentRecords = localStorage.getItem('radiotherapy_paymentRecords');
        const storedCommunicationRecords = localStorage.getItem('radiotherapy_communicationRecords');
        const storedSchedules = localStorage.getItem('radiotherapy_schedules');
        const storedUsers = localStorage.getItem('radiotherapy_users');

        if (storedPatients) this.patients = JSON.parse(storedPatients);
        if (storedPlans) this.plans = JSON.parse(storedPlans);
        if (storedTreatmentRecords) this.treatmentRecords = JSON.parse(storedTreatmentRecords);
        if (storedPaymentRecords) this.paymentRecords = JSON.parse(storedPaymentRecords);
        if (storedCommunicationRecords) this.communicationRecords = JSON.parse(storedCommunicationRecords);
        if (storedSchedules) this.schedules = JSON.parse(storedSchedules);
        if (storedUsers) this.users = JSON.parse(storedUsers);
        
        this.cleanExpiredMessages();
    }
    
    cleanExpiredMessages() {
        const now = new Date();
        const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        
        const beforeCount = this.communicationRecords.length;
        
        this.communicationRecords = this.communicationRecords.filter(record => {
            if (record.type === '回访记录' || record.type === '患者回访') return true;
            
            const msgDate = new Date(record.created_at || record.creationDate);
            return msgDate >= sevenDaysAgo;
        });
        
        const afterCount = this.communicationRecords.length;
        const deletedCount = beforeCount - afterCount;
        
        if (deletedCount > 0) {
            console.log(`已自动清理 ${deletedCount} 条过期消息（超过7天）`);
            localStorage.setItem('radiotherapy_communicationRecords', JSON.stringify(this.communicationRecords));
        }
    }

    async saveToStorage() {
        const supabaseConfigured = await this.checkSupabaseConfigured();
        
        if (supabaseConfigured) {
            try {
                const db = window.db;
                
                if (!db || !db.patients) {
                    console.error('Supabase数据库操作对象未初始化');
                    throw new Error('Supabase数据库操作对象未初始化');
                }
                
                console.log('开始保存数据到Supabase...');
                
                let saveSuccess = true;
                
                // 保存患者数据到 Supabase
                for (const patient of this.patients) {
                    try {
                        // 先通过ID检查患者是否存在
                        let existing = await db.patients.getById(patient.id);
                        
                        // 如果通过ID找不到，再通过手机号检查
                        if (!existing && patient.phone) {
                            existing = await db.patients.getByPhone(patient.phone);
                        }
                        
                        // 只包含数据库表中存在的列
                        const patientData = {
                            id: patient.id,
                            name: patient.name || '',
                            gender: patient.gender || '',
                            age: patient.age || 0,
                            phone: patient.phone || '',
                            diagnosis: patient.diagnosis || '',
                            bodyPart: patient.bodyPart || '',
                            medicalAdvice: patient.medicalAdvice || '',
                            targetArea: patient.targetArea ? JSON.stringify(patient.targetArea) : null,
                            registrationDate: patient.registrationDate || '',
                            status: patient.status || '',
                            created_at: patient.created_at || new Date().toISOString()
                        };
                        
                        if (existing) {
                            // 如果患者存在，使用现有记录的ID进行更新
                            patientData.id = existing.id;
                            await db.patients.update(existing.id, patientData);
                        } else {
                            await db.patients.create(patientData);
                        }
                    } catch (error) {
                        console.error('保存患者失败:', patient.id, error);
                        saveSuccess = false;
                    }
                }
                
                // 保存计划数据到 Supabase
                if (db.plans) {
                    for (const plan of this.plans) {
                        try {
                            const existing = await db.plans.getById(plan.id);
                            const planData = {
                                id: plan.id,
                                patientId: plan.patientId || '',
                                physicist: plan.physicist || '待定',
                                targetArea: plan.targetArea || [],
                                dose: plan.dose || plan.prescribedDose || 0,
                                fractionDose: plan.fractionDose || 0,
                                fractionCount: plan.fractionCount || 0,
                                name: plan.name || '',
                                description: plan.description || '',
                                completedDate: plan.completedDate || null,
                                creationDate: plan.creationDate || new Date().toISOString(),
                                approvalDate: plan.approvalDate || null,
                                confirmationDate: plan.confirmationDate || null,
                                status: plan.status || '待审批',
                                created_at: plan.created_at || new Date().toISOString()
                            };
                            if (existing) {
                                await db.plans.update(plan.id, planData);
                            } else {
                                await db.plans.create(planData);
                            }
                        } catch (error) {
                            console.error('保存计划失败:', plan.id, error);
                            saveSuccess = false;
                        }
                    }
                }
                
                // 保存排程数据到 Supabase
                if (db.schedules) {
                    for (const schedule of this.schedules) {
                        try {
                            const existing = await db.schedules.getById(schedule.id);
                            // 使用驼峰命名的键名，Supabase会自动处理
                            const scheduleData = {
                                id: schedule.id,
                                patientId: schedule.patientId || '',
                                planId: schedule.planId || '',
                                startDate: schedule.startDate || '',
                                endDate: schedule.endDate || null,
                                treatmentDays: schedule.treatmentDays || '',
                                totalFractions: schedule.totalFractions || 0,
                                completedFractions: schedule.completedFractions || 0,
                                status: schedule.status || '',
                                creationDate: schedule.creationDate || '',
                                created_at: schedule.created_at || new Date().toISOString()
                            };
                            if (existing) {
                                await db.schedules.update(schedule.id, scheduleData);
                            } else {
                                await db.schedules.create(scheduleData);
                            }
                        } catch (error) {
                            console.error('保存排程失败:', schedule.id, error);
                            saveSuccess = false;
                        }
                    }
                }
                
                // 保存通知数据到 Supabase
                if (db.communications) {
                    for (const communication of this.communicationRecords) {
                        try {
                            let existing = null;
                            try {
                                existing = await db.communications.getById(communication.id);
                            } catch (e) {
                                console.log('查询通知失败，尝试创建:', communication.id);
                            }
                            
                            const communicationData = {
                                id: communication.id,
                                patientId: communication.patientId || '',
                                content: communication.content || '',
                                type: communication.type || '',
                                status: communication.status || '未读',
                                sender: communication.sender || '技师',
                                created_at: communication.created_at || new Date().toISOString()
                            };
                            
                            if (existing) {
                                await db.communications.update(communication.id, communicationData);
                            } else {
                                try {
                                    await db.communications.create(communicationData);
                                } catch (createError) {
                                    if (createError.code === '23505') {
                                        console.log('通知已存在，尝试更新:', communication.id);
                                        await db.communications.update(communication.id, communicationData);
                                    } else {
                                        throw createError;
                                    }
                                }
                            }
                        } catch (error) {
                            console.error('保存通知失败:', communication.id, error);
                            saveSuccess = false;
                        }
                    }
                }
                
                // 保存治疗记录到 Supabase
                if (db.treatments) {
                    for (const record of this.treatmentRecords) {
                        try {
                            const existing = await db.treatments.getById(record.id);
                            const recordData = {
                                id: record.id,
                                patientid: record.patientId || '',
                                planid: record.planId || '',
                                scheduleid: record.scheduleId || '',
                                fractionnumber: record.fractionNumber || 0,
                                treatmentdate: record.treatmentDate || '',
                                treatmenttime: record.treatmentTime || '',
                                dose: record.dose || 0,
                                note: record.note || '',
                                technician: record.technician || '',
                                created_at: record.created_at || new Date().toISOString()
                            };
                            if (existing) {
                                await db.treatments.update(record.id, recordData);
                            } else {
                                await db.treatments.create(recordData);
                            }
                        } catch (error) {
                            console.error('保存治疗记录失败:', record.id, error);
                            saveSuccess = false;
                        }
                    }
                }
                
                // 保存收费记录到 Supabase
                if (db.payments) {
                    for (const payment of this.paymentRecords) {
                        try {
                            const existing = await db.payments.getById(payment.id);
                            const paymentData = {
                                id: payment.id,
                                patientid: payment.patientId || '',
                                count: payment.count || 0,
                                amount: payment.amount || 0,
                                paymentmethod: payment.paymentMethod || '',
                                note: payment.note || '',
                                cashier: payment.cashier || '',
                                paymentdate: payment.paymentDate || '',
                                created_at: payment.created_at || new Date().toISOString()
                            };
                            if (existing) {
                                await db.payments.update(payment.id, paymentData);
                            } else {
                                await db.payments.create(paymentData);
                            }
                        } catch (error) {
                            console.error('保存收费记录失败:', payment.id, error);
                            saveSuccess = false;
                        }
                    }
                }
                
                if (saveSuccess) {
                    console.log('Supabase模式，数据已自动保存到云端');
                } else {
                    console.log('Supabase保存失败，降级到本地存储');
                    this.saveToLocal();
                }
            } catch (error) {
                console.error('Supabase保存失败:', error);
                console.log('降级到本地存储');
                this.saveToLocal();
            }
        } else {
            this.saveToLocal();
        }
    }

    saveToLocal() {
        if (window.StorageManager) {
            StorageManager.saveMultiple({
                'radiotherapy_patients': this.patients,
                'radiotherapy_plans': this.plans,
                'radiotherapy_treatmentRecords': this.treatmentRecords,
                'radiotherapy_paymentRecords': this.paymentRecords,
                'radiotherapy_communicationRecords': this.communicationRecords,
                'radiotherapy_schedules': this.schedules
            });
        } else {
            localStorage.setItem('radiotherapy_patients', JSON.stringify(this.patients));
            localStorage.setItem('radiotherapy_plans', JSON.stringify(this.plans));
            localStorage.setItem('radiotherapy_treatmentRecords', JSON.stringify(this.treatmentRecords));
            localStorage.setItem('radiotherapy_paymentRecords', JSON.stringify(this.paymentRecords));
            localStorage.setItem('radiotherapy_communicationRecords', JSON.stringify(this.communicationRecords));
            localStorage.setItem('radiotherapy_schedules', JSON.stringify(this.schedules));
        }
    }

    quickSave(types) {
        if (window.StorageManager) {
            const dataMap = {};
            if (types.includes('patients')) dataMap['radiotherapy_patients'] = this.patients;
            if (types.includes('plans')) dataMap['radiotherapy_plans'] = this.plans;
            if (types.includes('schedules')) dataMap['radiotherapy_schedules'] = this.schedules;
            if (types.includes('treatmentRecords')) dataMap['radiotherapy_treatmentRecords'] = this.treatmentRecords;
            if (types.includes('paymentRecords')) dataMap['radiotherapy_paymentRecords'] = this.paymentRecords;
            if (types.includes('communicationRecords')) dataMap['radiotherapy_communicationRecords'] = this.communicationRecords;
            if (types.includes('users')) dataMap['radiotherapy_users'] = this.users;
            StorageManager.saveMultiple(dataMap);
        } else {
            if (types.includes('patients')) localStorage.setItem('radiotherapy_patients', JSON.stringify(this.patients));
            if (types.includes('plans')) localStorage.setItem('radiotherapy_plans', JSON.stringify(this.plans));
            if (types.includes('schedules')) localStorage.setItem('radiotherapy_schedules', JSON.stringify(this.schedules));
            if (types.includes('treatmentRecords')) localStorage.setItem('radiotherapy_treatmentRecords', JSON.stringify(this.treatmentRecords));
            if (types.includes('paymentRecords')) localStorage.setItem('radiotherapy_paymentRecords', JSON.stringify(this.paymentRecords));
            if (types.includes('communicationRecords')) localStorage.setItem('radiotherapy_communicationRecords', JSON.stringify(this.communicationRecords));
            if (types.includes('users')) localStorage.setItem('radiotherapy_users', JSON.stringify(this.users));
        }
    }

    async syncToCloud() {
        console.log('开始手动同步数据到云端...');
        let successCount = 0;
        let errorCount = 0;
        
        try {
            const db = window.db;
            
            console.log('待同步数据统计:');
            console.log('患者数量:', this.patients.length);
            console.log('计划数量:', this.plans.length);
            console.log('排程数量:', this.schedules.length);
            console.log('通知数量:', this.communicationRecords.length);
            
            // 1. 同步患者数据（先同步患者，因为其他数据依赖患者）
            console.log('开始同步患者数据...');
            for (const patient of this.patients) {
                try {
                    console.log('处理患者:', patient.id, patient.name);
                    // 检查患者是否已存在
                    const existing = await db.patients.getById(patient.id);
                    console.log('患者是否存在:', existing ? '是' : '否');
                    
                    // 准备患者数据，确保格式正确
                    const patientData = {
                        id: patient.id,
                        name: patient.name || '',
                        gender: patient.gender || '',
                        age: patient.age || 0,
                        phone: patient.phone || '',
                        diagnosis: patient.diagnosis || '',
                        bodyPart: patient.bodyPart || '',
                        medicalAdvice: patient.medicalAdvice || '',
                        targetArea: patient.targetArea ? JSON.stringify(patient.targetArea) : null,
                        registrationDate: patient.registrationDate || '',
                        status: patient.status || '',
                        created_at: patient.created_at || new Date().toISOString()
                    };
                    
                    if (existing) {
                        console.log('更新患者:', patient.id);
                        await db.patients.update(patient.id, patientData);
                    } else {
                        console.log('创建患者:', patient.id);
                        await db.patients.create(patientData);
                    }
                    console.log('同步患者成功:', patient.id);
                    successCount++;
                } catch (error) {
                    console.error('同步患者失败:', patient.id, error.message);
                    errorCount++;
                }
            }
            
            // 2. 同步计划数据
            console.log('开始同步计划数据...');
            for (const plan of this.plans) {
                try {
                    console.log('处理计划:', plan.id);
                    const existing = await db.plans.getById(plan.id);
                    console.log('计划是否存在:', existing ? '是' : '否');
                    
                    const planData = {
                        id: plan.id,
                        patientId: plan.patientId || '',
                        physicist: plan.physicist || '待定',
                        targetArea: plan.targetArea || [],
                        dose: plan.dose || plan.prescribedDose || 0,
                        fractionDose: plan.fractionDose || 0,
                        fractionCount: plan.fractionCount || 0,
                        name: plan.name || '',
                        description: plan.description || '',
                        completedDate: plan.completedDate || null,
                        creationDate: plan.creationDate || new Date().toISOString(),
                        approvalDate: plan.approvalDate || null,
                        confirmationDate: plan.confirmationDate || null,
                        status: plan.status || '待审批',
                        created_at: plan.created_at || new Date().toISOString()
                    };
                    
                    if (existing) {
                        console.log('更新计划:', plan.id);
                        await db.plans.update(plan.id, planData);
                    } else {
                        console.log('创建计划:', plan.id);
                        await db.plans.create(planData);
                    }
                    console.log('同步计划成功:', plan.id);
                    successCount++;
                } catch (error) {
                    console.error('同步计划失败:', plan.id, error.message);
                    errorCount++;
                }
            }
            
            // 3. 同步排程数据
            console.log('开始同步排程数据...');
            for (const schedule of this.schedules) {
                try {
                    console.log('处理排程:', schedule.id);
                    const existing = await db.schedules.getById(schedule.id);
                    console.log('排程是否存在:', existing ? '是' : '否');
                    
                    // 使用驼峰命名的键名，Supabase会自动处理
                    const scheduleData = {
                        id: schedule.id,
                        patientId: schedule.patientId || '',
                        planId: schedule.planId || '',
                        startDate: schedule.startDate || '',
                        endDate: schedule.endDate || null,
                        treatmentDays: schedule.treatmentDays || '',
                        totalFractions: schedule.totalFractions || 0,
                        completedFractions: schedule.completedFractions || 0,
                        status: schedule.status || '',
                        creationDate: schedule.creationDate || '',
                        created_at: schedule.created_at || new Date().toISOString()
                    };
                    
                    if (existing) {
                        console.log('更新排程:', schedule.id);
                        await db.schedules.update(schedule.id, scheduleData);
                    } else {
                        console.log('创建排程:', schedule.id);
                        await db.schedules.create(scheduleData);
                    }
                    console.log('同步排程成功:', schedule.id);
                    successCount++;
                } catch (error) {
                    console.error('同步排程失败:', schedule.id, error.message);
                    errorCount++;
                }
            }
            
            // 4. 同步通知数据
            console.log('开始同步通知数据...');
            for (const communication of this.communicationRecords) {
                try {
                    console.log('处理通知:', communication.id);
                    const existing = await db.communications.getById(communication.id);
                    console.log('通知是否存在:', existing ? '是' : '否');
                    
                    // 使用驼峰命名的键名，Supabase会自动处理
                    const communicationData = {
                        id: communication.id,
                        patientId: communication.patientId || '',
                        patientName: communication.patientName || '',
                        content: communication.content || '',
                        type: communication.type || '',
                        sender: communication.sender || '',
                        creationDate: communication.creationDate || '',
                        created_at: communication.created_at || new Date().toISOString()
                    };
                    
                    if (existing) {
                        console.log('更新通知:', communication.id);
                        await db.communications.update(communication.id, communicationData);
                    } else {
                        console.log('创建通知:', communication.id);
                        await db.communications.create(communicationData);
                    }
                    console.log('同步通知成功:', communication.id);
                    successCount++;
                } catch (error) {
                    console.error('同步通知失败:', communication.id, error.message);
                    errorCount++;
                }
            }
            
            console.log(`手动同步完成: 成功 ${successCount} 条, 失败 ${errorCount} 条`);
            return successCount > 0;
        } catch (error) {
            console.error('手动同步失败:', error.message);
            return false;
        }
    }

    addSampleData() {
        if (this.patients.length === 0) {
            this.patients.push({
                id: 'P001',
                name: '张三',
                gender: '男',
                age: 45,
                phone: '13800138001',
                diagnosis: '肺癌',
                registrationDate: '2026-03-20',
                status: '治疗中'
            });
            this.patients.push({
                id: 'P002',
                name: '李四',
                gender: '女',
                age: 52,
                phone: '13800138002',
                diagnosis: '乳腺癌',
                registrationDate: '2026-03-21',
                status: '待治疗'
            });
        }
        this.saveToStorage();
    }

    setupEventListeners() {
        document.querySelectorAll('.role-card').forEach(card => {
            card.addEventListener('click', (e) => {
                const role = e.currentTarget.dataset.role;
                this.selectRole(role);
            });
        });
        
        document.getElementById('loginForm').addEventListener('submit', (e) => {
            e.preventDefault();
            this.handleLogin();
        });
        
        document.getElementById('changePasswordForm').addEventListener('submit', (e) => {
            e.preventDefault();
            this.handleChangePassword();
        });
        
        this.checkRememberedRole();
    }
    
    checkRememberedRole() {
        const rememberedRole = localStorage.getItem('radiotherapy_rememberedRole');
        const rememberedUsername = localStorage.getItem('radiotherapy_rememberedUsername');
        
        if (rememberedRole && rememberedUsername) {
            this.currentRole = rememberedRole;
            
            const user = this.users.find(u => u.username === rememberedUsername && u.role === rememberedRole);
            if (user) {
                document.getElementById('loginTitle').textContent = `${this.getRoleName(rememberedRole)}登录`;
                document.getElementById('loginUsername').value = rememberedUsername;
            }
        }
    }

    selectRole(role) {
        this.currentRole = role;
        
        if (role === 'patient') {
            const roleSelection = document.getElementById('roleSelection');
            if (roleSelection) {
                roleSelection.classList.add('hidden');
            }
            
            const targetPanel = document.getElementById('patientPanel');
            if (targetPanel) {
                targetPanel.classList.remove('hidden');
                targetPanel.classList.add('active');
            }
            
            this.showWelcomeMessage(role);
            return;
        }
        
        const roleNames = {
            'doctor': '医生',
            'physicist': '物理师',
            'nurse': '护士',
            'technician': '技师',
            'cashier': '收费员',
            'coordinator': '协调员',
            'admin': '管理员'
        };
        
        document.getElementById('loginTitle').textContent = `${roleNames[role]}登录`;
        
        const roleSelection = document.getElementById('roleSelection');
        if (roleSelection) {
            roleSelection.classList.add('hidden');
        }
        
        document.querySelectorAll('.panel').forEach(panel => {
            panel.classList.remove('active');
        });
        
        const loginPanel = document.getElementById('loginPanel');
        if (loginPanel) {
            loginPanel.classList.remove('hidden');
            loginPanel.classList.add('active');
        }
        
        // 清空登录表单，每次都需要重新输入
        document.getElementById('loginUsername').value = '';
        document.getElementById('loginPassword').value = '';
        document.getElementById('rememberRole').checked = false;
    }
    
    handleLogin() {
        const username = document.getElementById('loginUsername').value.trim();
        const password = document.getElementById('loginPassword').value;
        const rememberRole = document.getElementById('rememberRole').checked;
        
        const user = this.users.find(u => u.username === username && u.role === this.currentRole);
        
        if (!user) {
            alert('用户名不存在或角色不匹配');
            return;
        }
        
        if (user.password !== password) {
            alert('密码错误');
            return;
        }
        
        this.currentUser = user;
        
        if (rememberRole) {
            localStorage.setItem('radiotherapy_rememberedRole', this.currentRole);
            localStorage.setItem('radiotherapy_rememberedUsername', username);
        } else {
            localStorage.removeItem('radiotherapy_rememberedRole');
            localStorage.removeItem('radiotherapy_rememberedUsername');
        }
        
        if (user.first_login !== false) {
            this.showChangePasswordPanel();
        } else {
            this.proceedToWorkspace(this.currentRole);
        }
    }
    
    showChangePasswordPanel() {
        document.querySelectorAll('.panel').forEach(panel => {
            panel.classList.remove('active');
        });
        
        const changePasswordPanel = document.getElementById('changePasswordPanel');
        if (changePasswordPanel) {
            changePasswordPanel.classList.remove('hidden');
            changePasswordPanel.classList.add('active');
        }
    }
    
    async handleChangePassword() {
        const newPassword = document.getElementById('newPasswordFirst').value;
        const confirmPassword = document.getElementById('confirmPasswordFirst').value;
        
        if (newPassword !== confirmPassword) {
            alert('两次输入的密码不一致');
            return;
        }
        
        if (newPassword.length < 6) {
            alert('密码长度至少6位');
            return;
        }
        
        this.currentUser.password = newPassword;
        this.currentUser.first_login = false;
        
        const userIndex = this.users.findIndex(u => u.id === this.currentUser.id);
        if (userIndex !== -1) {
            this.users[userIndex] = this.currentUser;
        }
        
        this.quickSave(['users']);
        
        try {
            const db = window.db;
            if (db && db.users) {
                await db.users.update(this.currentUser.id, {
                    password: newPassword,
                    first_login: false
                });
            }
        } catch (err) {
            console.error('更新用户密码到云端失败:', err);
        }
        
        alert('密码修改成功');
        this.proceedToWorkspace(this.currentRole);
    }
    
    proceedToWorkspace(role) {
        document.querySelectorAll('.panel').forEach(panel => {
            panel.classList.remove('active');
        });
        
        const panelMap = {
            'doctor': 'doctorPanel',
            'physicist': 'physicistPanel',
            'nurse': 'nursePanel',
            'technician': 'technicianPanel',
            'cashier': 'cashierPanel',
            'coordinator': 'coordinatorPanel',
            'patient': 'patientPanel',
            'admin': 'adminPanel'
        };
        
        const targetPanel = document.getElementById(panelMap[role]);
        if (targetPanel) {
            targetPanel.classList.remove('hidden');
            targetPanel.classList.add('active');
        }
        
        this.showWelcomeMessage(role);
    }

    generateDoctorTasks() {
        let tasks = [];
        const currentDoctorId = this.currentUser ? this.currentUser.id : null;
        
        // 如果没有登录用户，不显示任何任务
        if (!currentDoctorId) {
            return '<p style="color: #666; padding: 10px 0;">请先登录</p>';
        }
        
        // 待画靶区的患者 - 只显示当前医生的患者
        const pendingTargetArea = this.patients.filter(p => 
            p.status === '待靶区' && p.doctorId === currentDoctorId
        );
        pendingTargetArea.forEach(p => {
            tasks.push({
                type: '靶区',
                patient: p.name,
                patientId: p.id,
                action: '画靶区',
                priority: 'high',
                currentStep: 2,
                onclick: `showTargetArea('${p.id}')`
            });
        });
        
        // 待审批的计划 - 只显示当前医生的患者
        const pendingApproval = this.plans.filter(p => p.status === '待审批');
        pendingApproval.forEach(plan => {
            const patient = this.patients.find(p => p.id === plan.patientId);
            if (patient && patient.doctorId === currentDoctorId) {
                tasks.push({
                    type: '审批',
                    patient: patient.name,
                    patientId: patient.id,
                    action: '审批计划',
                    priority: 'medium',
                    currentStep: 3,
                    onclick: `showPlanApproval()`
                });
            }
        });
        
        if (tasks.length === 0) {
            return '<p style="color: #666; padding: 10px 0;">✅ 暂无待办事项</p>';
        }
        
        const styleHTML = `
            <style>
                @keyframes arrowBounce {
                    0%, 100% { 
                        transform: translateX(0) scale(1); 
                        text-shadow: 0 0 0 transparent;
                    }
                    50% { 
                        transform: translateX(3px) scale(1.15); 
                        text-shadow: 0 0 6px #ff5722;
                    }
                }
                @keyframes stepPulse {
                    0%, 100% { box-shadow: 0 0 0 0 rgba(255, 152, 0, 0.4); }
                    50% { box-shadow: 0 0 0 6px rgba(255, 152, 0, 0); }
                }
                .arrow-active {
                    text-shadow: 0 0 3px #ff5722;
                }
                @media (max-width: 480px) {
                    .flow-step { padding: 3px 6px !important; font-size: 10px !important; }
                    .flow-arrow { font-size: 12px !important; margin: 0 1px !important; }
                }
            </style>
        `;
        
        const tasksHTML = tasks.map(task => {
            const steps = ['登记患者', '画靶区', '审批计划', '确认计划', '排程'];
            
            const flowHTML = steps.map((step, index) => {
                const isCurrent = (task.currentStep === index + 1);
                const isCompleted = (task.currentStep > index + 1);
                const bgColor = isCompleted ? '#4CAF50' : (isCurrent ? '#ff9800' : '#e0e0e0');
                const textColor = isCompleted || isCurrent ? 'white' : '#666';
                const isNext = (index === task.currentStep - 2);
                const arrow = index < steps.length - 1 ? `
                    <span class="flow-arrow ${isNext ? 'arrow-active' : ''}" style="display: inline-block; color: ${isNext ? '#ff5722' : '#bbb'}; margin: 0 2px; font-size: ${isNext ? '16px' : '14px'}; font-weight: bold; ${isNext ? 'animation: arrowBounce 1.2s ease-in-out infinite;' : ''}">${isNext ? '➤' : '→'}</span>
                ` : '';
                return `
                    <span class="flow-step" style="display: inline-block; padding: 4px 10px; border-radius: 15px; font-size: 11px; background: ${bgColor}; color: ${textColor}; ${isCurrent ? 'animation: stepPulse 1s ease-in-out infinite;' : ''}">
                        ${isCompleted ? '✓' : (index + 1)}. ${step}
                    </span>${arrow}
                `;
            }).join('');
            
            return `
            <div style="padding: 12px; border-bottom: 1px solid #ffe0b2; cursor: pointer;" onclick="${task.onclick}">
                <div style="margin-bottom: 8px;">
                    <span style="display: inline-block; padding: 2px 8px; border-radius: 4px; font-size: 12px; margin-right: 10px; background: ${task.priority === 'high' ? '#ffebee' : '#e3f2fd'}; color: ${task.priority === 'high' ? '#c62828' : '#1565c0'};">
                        ${task.type}
                    </span>
                    <span style="font-weight: bold;">${task.patient}</span>
                    <span style="color: #666; margin-left: 10px;">- ${task.action}</span>
                    <span style="float: right; color: #ff9800;">→</span>
                </div>
                <div style="margin-top: 5px;">
                    ${flowHTML}
                </div>
            </div>
        `}).join('');
        
        return styleHTML + tasksHTML;
    }

    generatePhysicistTasks() {
        let tasks = [];
        const currentPhysicistId = this.currentUser ? this.currentUser.id : null;
        
        // 待制作计划的患者 - 所有物理师可见，排除已有计划的患者
        const pendingPlans = this.patients.filter(p => {
            if (p.status !== '待计划') return false;
            const hasPlan = this.plans.some(pl => pl.patientId === p.id);
            return !hasPlan;
        });
        pendingPlans.forEach(p => {
            tasks.push({
                type: '计划',
                patient: p.name,
                patientId: p.id,
                action: '制作计划',
                priority: 'high',
                currentStep: 2,
                onclick: `showPlanCreation()`
            });
        });
        
        // 待审批的计划 - 所有物理师可见，同一患者只显示一次
        const pendingApproval = this.plans.filter(p => p.status === '待审批');
        const approvalPatientIds = new Set();
        pendingApproval.forEach(plan => {
            const patient = this.patients.find(p => p.id === plan.patientId);
            if (patient && !approvalPatientIds.has(patient.id)) {
                approvalPatientIds.add(patient.id);
                tasks.push({
                    type: '审批',
                    patient: patient.name,
                    patientId: patient.id,
                    action: '审批计划',
                    priority: 'high',
                    currentStep: 3,
                    onclick: `showPlanApproval()`
                });
            }
        });
        
        // 待确认的计划 - 只显示当前物理师制作的计划，同一患者只显示一次
        const pendingConfirmation = this.plans.filter(p => 
            p.status === '已批准' && (!currentPhysicistId || p.physicistId === currentPhysicistId)
        );
        const confirmationPatientIds = new Set();
        pendingConfirmation.forEach(plan => {
            const patient = this.patients.find(p => p.id === plan.patientId);
            if (patient && !confirmationPatientIds.has(patient.id)) {
                confirmationPatientIds.add(patient.id);
                tasks.push({
                    type: '确认',
                    patient: patient.name,
                    patientId: patient.id,
                    action: '确认计划',
                    priority: 'medium',
                    currentStep: 4,
                    onclick: `showPlanConfirmation()`
                });
            }
        });
        
        // 待排程的患者 - 只显示当前物理师确认的计划
        const pendingScheduling = this.patients.filter(p => {
            const confirmedPlan = this.plans.find(pl => 
                pl.patientId === p.id && 
                pl.status === '已确认' &&
                (!currentPhysicistId || pl.physicistId === currentPhysicistId)
            );
            const hasSchedule = this.schedules.some(s => s.patientId === p.id);
            return confirmedPlan && !hasSchedule;
        });
        pendingScheduling.forEach(p => {
            tasks.push({
                type: '排程',
                patient: p.name,
                patientId: p.id,
                action: '安排治疗',
                priority: 'medium',
                currentStep: 5,
                onclick: `showScheduling()`
            });
        });
        
        if (tasks.length === 0) {
            return '<p style="color: #666; padding: 10px 0;">✅ 暂无待办事项</p>';
        }
        
        const styleHTML = `
            <style>
                @keyframes arrowBounce {
                    0%, 100% { 
                        transform: translateX(0) scale(1); 
                        text-shadow: 0 0 0 transparent;
                    }
                    50% { 
                        transform: translateX(3px) scale(1.15); 
                        text-shadow: 0 0 6px #ff5722;
                    }
                }
                @keyframes stepPulse {
                    0%, 100% { box-shadow: 0 0 0 0 rgba(255, 152, 0, 0.4); }
                    50% { box-shadow: 0 0 0 6px rgba(255, 152, 0, 0); }
                }
                .arrow-active {
                    text-shadow: 0 0 3px #ff5722;
                }
                @media (max-width: 480px) {
                    .flow-step { padding: 3px 6px !important; font-size: 10px !important; }
                    .flow-arrow { font-size: 12px !important; margin: 0 1px !important; }
                }
            </style>
        `;
        
        const tasksHTML = tasks.map(task => {
            const steps = ['登记患者', '制作计划', '审批计划', '确认计划', '安排治疗'];
            
            const flowHTML = steps.map((step, index) => {
                const isCurrent = (task.currentStep === index + 1);
                const isCompleted = (task.currentStep > index + 1);
                const bgColor = isCompleted ? '#4CAF50' : (isCurrent ? '#ff9800' : '#e0e0e0');
                const textColor = isCompleted || isCurrent ? 'white' : '#666';
                const isNext = (index === task.currentStep - 2);
                const arrow = index < steps.length - 1 ? `
                    <span class="flow-arrow ${isNext ? 'arrow-active' : ''}" style="display: inline-block; color: ${isNext ? '#ff5722' : '#bbb'}; margin: 0 2px; font-size: ${isNext ? '16px' : '14px'}; font-weight: bold; ${isNext ? 'animation: arrowBounce 1.2s ease-in-out infinite;' : ''}">${isNext ? '➤' : '→'}</span>
                ` : '';
                return `
                    <span class="flow-step" style="display: inline-block; padding: 4px 10px; border-radius: 15px; font-size: 11px; background: ${bgColor}; color: ${textColor}; ${isCurrent ? 'animation: stepPulse 1s ease-in-out infinite;' : ''}">
                        ${isCompleted ? '✓' : (index + 1)}. ${step}
                    </span>${arrow}
                `;
            }).join('');
            
            return `
            <div style="padding: 12px; border-bottom: 1px solid #ffe0b2; cursor: pointer;" onclick="${task.onclick}">
                <div style="margin-bottom: 8px;">
                    <span style="display: inline-block; padding: 2px 8px; border-radius: 4px; font-size: 12px; margin-right: 10px; background: ${task.priority === 'high' ? '#ffebee' : '#e3f2fd'}; color: ${task.priority === 'high' ? '#c62828' : '#1565c0'};">
                        ${task.type}
                    </span>
                    <span style="font-weight: bold;">${task.patient}</span>
                    <span style="color: #666; margin-left: 10px;">- ${task.action}</span>
                    <span style="float: right; color: #ff9800;">→</span>
                </div>
                <div style="margin-top: 5px;">
                    ${flowHTML}
                </div>
            </div>
        `}).join('');
        
        return styleHTML + tasksHTML;
    }

    generateNurseTasks() {
        let tasks = [];
        
        const afterloadingPatients = this.patients.filter(p => {
            let ta = p.targetArea;
            if (typeof ta === 'string') try { ta = JSON.parse(ta); } catch(e) {}
            return ta && ta.treatmentMethod === '后装';
        });
        
        afterloadingPatients.forEach(p => {
            const schedule = this.schedules.find(s => s.patientId === p.id);
            const plan = this.plans.find(pl => pl.patientId === p.id);
            const treatmentRecords = this.treatmentRecords.filter(tr => tr.patientId === p.id);
            const completedCount = schedule?.completedFractions || treatmentRecords.length || 0;
            const totalCount = schedule?.totalFractions || 25;
            
            let currentFlowStep = 0;
            let flowStatus = '';
            
            if (p.status === '待靶区') {
                currentFlowStep = 1;
                flowStatus = '画靶区';
            } else if (p.status === '待计划') {
                currentFlowStep = 2;
                flowStatus = '制做计划';
            } else if (p.status === '待审批' || p.status === '已批准') {
                currentFlowStep = 3;
                flowStatus = '审批计划';
            } else if (p.status === '待确认' || (plan && plan.status === '已批准')) {
                currentFlowStep = 4;
                flowStatus = '确认计划';
            } else if (p.status === '待排程') {
                currentFlowStep = 5;
                flowStatus = '创建排程';
            } else if (p.status === '待治疗' || p.status === '治疗中') {
                currentFlowStep = 6;
                flowStatus = '后装治疗';
            } else if (p.status === '治疗完成') {
                currentFlowStep = 7;
                flowStatus = '已完成';
            }
            
            const canTreat = p.status === '待治疗' || p.status === '治疗中';
            
            tasks.push({
                type: '后装治疗',
                patient: p.name,
                patientId: p.id,
                status: p.status,
                action: canTreat ? '协助治疗' : '查看进度',
                priority: canTreat ? 'high' : 'normal',
                currentStep: completedCount,
                totalStep: totalCount,
                currentFlowStep: currentFlowStep,
                flowStatus: flowStatus,
                canTreat: canTreat,
                onclick: canTreat ? `showNurseAfterloadingDetail('${p.id}')` : `showNursePatientFlow('${p.id}')`
            });
        });
        
        tasks.sort((a, b) => {
            if (a.canTreat && !b.canTreat) return -1;
            if (!a.canTreat && b.canTreat) return 1;
            return a.currentFlowStep - b.currentFlowStep;
        });
        
        if (tasks.length === 0) {
            return '<p style="color: #666; padding: 10px 0;">✅ 暂无后装治疗患者</p>';
        }
        
        const styleHTML = `
            <style>
                @keyframes nurseArrowBounce {
                    0%, 100% { 
                        transform: translateX(0) scale(1); 
                        text-shadow: 0 0 0 transparent;
                    }
                    50% { 
                        transform: translateX(3px) scale(1.15); 
                        text-shadow: 0 0 6px #e91e63;
                    }
                }
                @keyframes nurseStepPulse {
                    0%, 100% { box-shadow: 0 0 0 0 rgba(233, 30, 99, 0.4); }
                    50% { box-shadow: 0 0 0 6px rgba(233, 30, 99, 0); }
                }
                @keyframes nurseProgressGlow {
                    0%, 100% { box-shadow: 0 0 5px rgba(233, 30, 99, 0.3); }
                    50% { box-shadow: 0 0 15px rgba(233, 30, 99, 0.6); }
                }
                .nurse-arrow-active {
                    text-shadow: 0 0 3px #e91e63;
                }
                @media (max-width: 480px) {
                    .nurse-flow-step { padding: 3px 6px !important; font-size: 10px !important; }
                    .nurse-flow-arrow { font-size: 12px !important; margin: 0 1px !important; }
                }
            </style>
        `;
        
        const tasksHTML = tasks.map(task => {
            const progressPercent = task.totalStep > 0 ? Math.round((task.currentStep / task.totalStep) * 100) : 0;
            
            const flowSteps = [
                { name: '登记患者', step: 1 },
                { name: '画靶区', step: 2 },
                { name: '制做计划', step: 3 },
                { name: '审批计划', step: 4 },
                { name: '确认计划', step: 5 },
                { name: '创建排程', step: 6 },
                { name: '🌸 后装治疗', step: 7 }
            ];
            
            const flowHTML = flowSteps.map((step, index) => {
                const isCompleted = task.currentFlowStep > step.step;
                const isCurrent = task.currentFlowStep === step.step;
                const bgColor = isCompleted ? '#4CAF50' : (isCurrent ? '#e91e63' : '#e0e0e0');
                const textColor = isCompleted || isCurrent ? 'white' : '#999';
                const animation = isCurrent ? 'animation: nurseStepPulse 1s ease-in-out infinite;' : '';
                
                const arrow = index < flowSteps.length - 1 ? `
                    <span class="nurse-flow-arrow ${isCurrent ? 'nurse-arrow-active' : ''}" 
                          style="color: ${isCurrent ? '#e91e63' : (isCompleted ? '#4CAF50' : '#ccc')}; 
                                 font-size: ${isCurrent ? '14px' : '12px'}; 
                                 font-weight: bold; 
                                 ${isCurrent ? 'animation: nurseArrowBounce 1.2s ease-in-out infinite;' : ''}">
                        ${isCurrent ? '➤' : '→'}
                    </span>
                ` : '';
                
                return `
                    <span class="nurse-flow-step" style="display: inline-block; padding: 3px 6px; border-radius: 12px; font-size: 10px; background: ${bgColor}; color: ${textColor}; ${animation}">
                        ${isCompleted ? '✓' : ''} ${step.name}
                    </span>${arrow}
                `;
            }).join('');
            
            const statusBadge = task.canTreat 
                ? `<span style="background: #e91e63; color: white; padding: 2px 8px; border-radius: 10px; font-size: 11px;">🌸 待治疗</span>`
                : `<span style="background: #ff9800; color: white; padding: 2px 8px; border-radius: 10px; font-size: 11px;">⏳ ${task.flowStatus}</span>`;
            
            return `
            <div style="padding: 12px; border-bottom: 1px solid #f8bbd9; cursor: pointer; transition: background 0.2s;" 
                 onclick="${task.onclick}"
                 onmouseover="this.style.background='#fce4ec'"
                 onmouseout="this.style.background='transparent'">
                <div style="margin-bottom: 8px; display: flex; align-items: center; justify-content: space-between;">
                    <div style="display: flex; align-items: center; gap: 8px;">
                        <span style="font-weight: bold; font-size: 14px;">${task.patient}</span>
                        ${statusBadge}
                    </div>
                    <span style="color: #e91e63; font-size: 16px;">→</span>
                </div>
                <div style="margin-bottom: 8px;">
                    ${flowHTML}
                </div>
                ${task.canTreat ? `
                <div style="margin-top: 8px;">
                    <div style="display: flex; justify-content: space-between; margin-bottom: 4px; font-size: 12px;">
                        <span style="color: #666;">治疗进度</span>
                        <span style="color: #e91e63; font-weight: bold;">${task.currentStep}/${task.totalStep} 次 (${progressPercent}%)</span>
                    </div>
                    <div style="background: #f5f5f5; border-radius: 10px; height: 8px; overflow: hidden;">
                        <div style="background: linear-gradient(90deg, #e91e63, #f48fb1); height: 100%; width: ${progressPercent}%; border-radius: 10px; ${progressPercent > 0 ? 'animation: nurseProgressGlow 2s ease-in-out infinite;' : ''}"></div>
                    </div>
                </div>
                ` : ''}
            </div>
        `}).join('');
        
        return styleHTML + tasksHTML;
    }

    showWelcomeMessage(role) {
        const welcomeMessages = {
            'doctor': {
                title: '欢迎使用医生工作台',
                content: `
                    <div class="alert alert-info">
                        <h3>👋 欢迎使用医生工作台</h3>
                        <p>您可以进行以下操作：</p>
                        <ul style="margin-left: 20px; margin-top: 10px;">
                            <li><strong>登记患者</strong> - 录入新患者的基本信息</li>
                            <li><strong>画靶区</strong> - 为患者绘制靶区并设置剂量</li>
                            <li><strong>审批计划</strong> - 审核物理师制作的放疗计划</li>
                        </ul>
                    </div>
                    
                    <div style="display: flex; gap: 10px; margin-bottom: 15px; flex-wrap: wrap;">
                        <button onclick="showPatientSearch('my')" class="action-btn" style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);">🔍 我的患者</button>
                        <button onclick="showPatientSearch('all')" class="action-btn" style="background: linear-gradient(135deg, #11998e 0%, #38ef7d 100%);">📋 全部患者</button>
                    </div>
                    
                    <div class="info-card" style="background: #fff3e0; border-left: 4px solid #ff9800;">
                        <h3 style="color: #e65100;">📋 我的待办</h3>
                        ${this.generateDoctorTasks()}
                    </div>
                    
                    <div class="info-card">
                        <h3>📊 当前统计</h3>
                        <div class="info-row">
                            <span class="info-label">总患者数:</span>
                            <span class="info-value">${this.patients.length} 人</span>
                        </div>
                        <div class="info-row">
                            <span class="info-label">待画靶区:</span>
                            <span class="info-value">${this.patients.filter(p => p.status === '待靶区').length} 人</span>
                        </div>
                        <div class="info-row">
                            <span class="info-label">待审批计划:</span>
                            <span class="info-value">${this.plans.filter(p => p.status === '待审批').length} 个</span>
                        </div>
                        <button onclick="showDoctorStatistics()" class="btn-submit" style="margin-top: 15px; background: #2196F3;">
                            📈 查看详细统计
                        </button>
                    </div>
                `
            },
            'physicist': {
                title: '欢迎使用物理师工作台',
                content: `
                    <div class="alert alert-info">
                        <h3>👋 欢迎使用物理师工作台</h3>
                        <p>您可以进行以下操作：</p>
                        <ul style="margin-left: 20px; margin-top: 10px;">
                            <li><strong>制作计划</strong> - 根据靶区信息制作放疗计划</li>
                            <li><strong>计划确认</strong> - 确认医生批准的治疗计划</li>
                            <li><strong>计划验证</strong> - 验证患者治疗计划</li>
                            <li><strong>排程管理</strong> - 为患者安排治疗时间表</li>
                        </ul>
                    </div>
                    
                    <div style="display: flex; gap: 10px; margin-bottom: 15px; flex-wrap: wrap;">
                        <button onclick="showPatientSearch('my')" class="action-btn" style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);">🔍 我的患者</button>
                        <button onclick="showPatientSearch('all')" class="action-btn" style="background: linear-gradient(135deg, #11998e 0%, #38ef7d 100%);">📋 全部患者</button>
                    </div>
                    
                    <div class="info-card" style="background: #fff3e0; border-left: 4px solid #ff9800;">
                        <h3 style="color: #e65100;">📋 我的待办</h3>
                        ${this.generatePhysicistTasks()}
                    </div>
                    
                    <div class="info-card">
                        <h3>📊 当前统计</h3>
                        <div class="info-row">
                            <span class="info-label">待制作计划:</span>
                            <span class="info-value">${this.patients.filter(p => p.status === '待计划').length} 人</span>
                        </div>
                        <div class="info-row">
                            <span class="info-label">待确认计划:</span>
                            <span class="info-value">${this.plans.filter(p => p.status === '已批准').length} 个</span>
                        </div>
                        <div class="info-row">
                            <span class="info-label">待排程:</span>
                            <span class="info-value">${this.patients.filter(p => p.status === '待排程').length} 人</span>
                        </div>
                        <button onclick="showPhysicistStatistics()" class="btn-submit" style="margin-top: 15px; background: #2196F3;">
                            📈 查看详细统计
                        </button>
                    </div>
                `
            },
            'nurse': {
                title: '欢迎使用护士工作台',
                content: `
                    <div class="alert alert-info">
                        <h3>👋 欢迎使用护士工作台</h3>
                        <p>您可以进行以下操作：</p>
                        <ul style="margin-left: 20px; margin-top: 10px;">
                            <li><strong>患者护理</strong> - 记录患者的护理情况</li>
                            <li><strong>协助治疗</strong> - 协助技师完成治疗过程</li>
                        </ul>
                    </div>
                    
                    <div style="display: flex; gap: 10px; margin-bottom: 15px; flex-wrap: wrap;">
                        <button onclick="showPatientSearch('my')" class="action-btn" style="background: linear-gradient(135deg, #f093fb 0%, #f5576c 100%);">🔍 后装患者</button>
                        <button onclick="showPatientSearch('all')" class="action-btn" style="background: linear-gradient(135deg, #11998e 0%, #38ef7d 100%);">📋 全部患者</button>
                    </div>
                    
                    <div class="info-card" style="background: #fff3e0; border-left: 4px solid #ff9800;">
                        <h3 style="color: #e65100;">📋 我的待办</h3>
                        ${this.generateNurseTasks()}
                    </div>
                    
                    <div class="info-card">
                        <h3>📊 当前统计</h3>
                        <div class="info-row">
                            <span class="info-label">总患者数:</span>
                            <span class="info-value">${this.patients.length} 人</span>
                        </div>
                        <div class="info-row">
                            <span class="info-label">治疗中:</span>
                            <span class="info-value">${this.patients.filter(p => p.status === '治疗中' || p.status === '待治疗').length} 人</span>
                        </div>
                        <div class="info-row">
                            <span class="info-label">后装治疗患者:</span>
                            <span class="info-value">${this.patients.filter(p => {
                                let ta = p.targetArea;
                                if (typeof ta === 'string') try { ta = JSON.parse(ta); } catch(e) {}
                                return ta && ta.treatmentMethod === '后装';
                            }).length} 人</span>
                        </div>
                    </div>
                `
            },
            'technician': {
                title: '欢迎使用技师工作台',
                content: `
                    <div class="alert alert-info">
                        <h3>👋 欢迎使用技师工作台</h3>
                        <p>您可以进行以下操作：</p>
                        <ul style="margin-left: 20px; margin-top: 10px;">
                            <li><strong>调用计划</strong> - 查看并执行待治疗计划</li>
                            <li><strong>记录放疗次数</strong> - 查看历史治疗记录</li>
                        </ul>
                    </div>
                    
                    <div style="display: flex; gap: 10px; margin-bottom: 15px; flex-wrap: wrap;">
                        <button onclick="showPatientSearch('my')" class="action-btn" style="background: linear-gradient(135deg, #4facfe 0%, #00f2fe 100%);">🔍 治疗中患者</button>
                        <button onclick="showPatientSearch('all')" class="action-btn" style="background: linear-gradient(135deg, #11998e 0%, #38ef7d 100%);">📋 全部患者</button>
                    </div>
                    
                    <div class="info-card">
                        <h3>📊 当前统计</h3>
                        <div class="info-row">
                            <span class="info-label">待执行计划:</span>
                            <span class="info-value">${this.schedules.filter(s => s.status !== '已完成').length} 个</span>
                        </div>
                        <div class="info-row">
                            <span class="info-label">累计治疗次数:</span>
                            <span class="info-value">${this.schedules.reduce((sum, s) => sum + (s.completedFractions || 0), 0)} 次</span>
                        </div>
                        <div class="info-row">
                            <span class="info-label">已记录治疗:</span>
                            <span class="info-value">${this.treatmentRecords.length} 次</span>
                        </div>
                    </div>
                `
            },
            'cashier': {
                title: '欢迎使用收费员工作台',
                content: `
                    <div class="alert alert-info">
                        <h3>👋 欢迎使用收费员工作台</h3>
                        <p>您可以进行以下操作：</p>
                        <ul style="margin-left: 20px; margin-top: 10px;">
                            <li><strong>收费管理</strong> - 根据治疗次数收取费用</li>
                            <li><strong>收费记录</strong> - 查看历史收费记录</li>
                        </ul>
                    </div>
                    
                    <div style="display: flex; gap: 10px; margin-bottom: 15px; flex-wrap: wrap;">
                        <button onclick="showPatientSearch('all')" class="action-btn" style="background: linear-gradient(135deg, #11998e 0%, #38ef7d 100%);">📋 全部患者</button>
                    </div>
                    
                    <div class="info-card">
                        <h3>📊 当前统计</h3>
                        <div class="info-row">
                            <span class="info-label">待收费患者:</span>
                            <span class="info-value">${this.patients.filter(p => {
                                const records = this.treatmentRecords.filter(tr => tr.patientId === p.id);
                                const paidRecords = this.paymentRecords.filter(pr => pr.patientId === p.id);
                                return records.length > paidRecords.length;
                            }).length} 人</span>
                        </div>
                        <div class="info-row">
                            <span class="info-label">总收费金额:</span>
                            <span class="info-value">¥${this.paymentRecords.reduce((sum, r) => sum + r.amount, 0)}</span>
                        </div>
                    </div>
                `
            },
            'coordinator': {
                title: '欢迎使用协调员工作台',
                content: `
                    <div class="alert alert-info">
                        <h3>👋 欢迎使用协调员工作台</h3>
                        <p>您可以进行以下操作：</p>
                        <ul style="margin-left: 20px; margin-top: 10px;">
                            <li><strong>患者沟通</strong> - 记录与患者的沟通情况</li>
                            <li><strong>沟通记录</strong> - 查看历史沟通记录</li>
                        </ul>
                    </div>
                    
                    <div style="display: flex; gap: 10px; margin-bottom: 15px; flex-wrap: wrap;">
                        <button onclick="showPatientSearch('all')" class="action-btn" style="background: linear-gradient(135deg, #11998e 0%, #38ef7d 100%);">📋 全部患者</button>
                    </div>
                    
                    <div class="info-card">
                        <h3>📊 当前统计</h3>
                        <div class="info-row">
                            <span class="info-label">总患者数:</span>
                            <span class="info-value">${this.patients.length} 人</span>
                        </div>
                        <div class="info-row">
                            <span class="info-label">沟通记录:</span>
                            <span class="info-value">${this.communicationRecords.length} 条</span>
                        </div>
                    </div>
                `
            },
            'admin': {
                title: '欢迎使用管理员工作台',
                content: `
                    <div class="info-card" style="background: linear-gradient(135deg, #3f51b5 0%, #1a237e 100%); margin-bottom: 15px; color: white;">
                        <h3 style="color: white;">🔐 管理员工作台</h3>
                        <p style="margin: 5px 0; opacity: 0.9;">系统管理报告</p>
                    </div>
                    
                    <div style="display: flex; gap: 10px; margin-bottom: 15px; flex-wrap: wrap;">
                        <button onclick="showPatientSearch('all')" class="action-btn" style="background: linear-gradient(135deg, #11998e 0%, #38ef7d 100%);">📋 全部患者</button>
                    </div>
                    
                    <div class="info-card" style="margin-bottom: 15px;">
                        <h3>📊 系统统计</h3>
                        <div class="info-row">
                            <span class="info-label">总患者数:</span>
                            <span class="info-value">${this.patients.length} 人</span>
                        </div>
                        <div class="info-row">
                            <span class="info-label">用户数量:</span>
                            <span class="info-value">${(this.users || []).length} 人</span>
                        </div>
                    </div>
                    
                    <div class="info-card">
                        <h3>⚙️ 管理功能</h3>
                        <p style="color: #666; margin-bottom: 10px;">您可以进行以下操作：</p>
                        <ul style="margin-left: 20px; color: #666;">
                            <li><strong>用户管理</strong> - 添加、删除用户，重置密码</li>
                            <li><strong>患者管理</strong> - 删除患者数据</li>
                            <li><strong>系统设置</strong> - 系统参数配置</li>
                        </ul>
                    </div>
                `
            }
        };

        const contentAreaMap = {
            'doctor': 'doctorContent',
            'physicist': 'physicistContent',
            'nurse': 'nurseContent',
            'technician': 'technicianContent',
            'cashier': 'cashierContent',
            'coordinator': 'coordinatorContent',
            'admin': 'adminContent'
        };

        const contentArea = document.getElementById(contentAreaMap[role]);
        if (contentArea && welcomeMessages[role]) {
            contentArea.innerHTML = welcomeMessages[role].content;
        }
    }

    generateId(prefix) {
        return prefix + Date.now().toString(36).toUpperCase();
    }

    showRoleSelection() {
        this.currentRole = null;
        document.getElementById('roleSelection').classList.remove('hidden');
        document.querySelectorAll('.panel').forEach(panel => panel.classList.remove('active'));
    }

    showModal(content) {
        document.getElementById('modalBody').innerHTML = content;
        document.getElementById('modal').classList.add('active');
    }

    closeModal() {
        document.getElementById('modal').classList.remove('active');
        if (this.currentRole) {
            setTimeout(() => {
                this.showWelcomeMessage(this.currentRole);
            }, 100);
        }
    }
}

const system = new RadiotherapySystem();
window.radiotherapySystem = system;

document.addEventListener('DOMContentLoaded', async () => {
    console.log('DOM加载完成，初始化系统');
    await system.init();
});

function showRoleSelection() {
    system.showRoleSelection();
}

function closeModal() {
    system.closeModal();
}

function selectBodyPart(btn) {
    console.log('selectBodyPart被调用，部位:', btn.dataset.part);
    document.querySelectorAll('.body-part-btn').forEach(b => b.classList.remove('selected'));
    btn.classList.add('selected');
    document.getElementById('selectedBodyPart').value = btn.dataset.part;
    
    const medicalAdviceGroup = document.getElementById('medicalAdviceGroup');
    console.log('医嘱组元素:', medicalAdviceGroup);
    
    if (medicalAdviceGroup) {
        medicalAdviceGroup.style.display = 'block';
        console.log('已设置display为block');
    }
    
    const doseLimits = {
        '头部': {
            title: '头部放疗剂量限制',
            content: '晶体小于6G, 眼睛小于45G, 脊髓小于40G, 腮腺小于45G, 视神经小于54G, PTV95大于95%剂量'
        },
        '胸部': {
            title: '胸部放疗剂量限制',
            content: '心脏40%小于30G, 肺20%小于28G, 脊髓小于45G, 食管小于50G'
        },
        '腹部': {
            title: '腹部放疗剂量限制',
            content: '肾脏50%小于45G, 肝脏小于40G, 脊髓小于45G, 小肠小于45G'
        },
        '肺部': {
            title: '肺部放疗剂量限制',
            content: '全肺体积小于28G, 脊髓小于45G, 食管小于54G'
        },
        '四肢': {
            title: '四肢放疗剂量限制',
            content: '关节小于50G, 骨骼小于30G, 脊髓小于45G'
        }
    };
    
    const limit = doseLimits[btn.dataset.part];
    console.log('剂量限制信息:', limit);
    
    const medicalAdvice = document.getElementById('medicalAdvice');
    console.log('医嘱textarea元素:', medicalAdvice);
    
    if (limit && medicalAdvice) {
        medicalAdvice.value = `${limit.title}\n\n${limit.content}`;
        console.log('已设置医嘱内容:', medicalAdvice.value);
    }
}

async function showPatientRegistration() {
    console.log('showPatientRegistration函数开始执行');
    const content = `
        <h2>登记患者</h2>
        <form id="patientRegistrationForm">
            <div class="form-group">
                <label>患者姓名</label>
                <input type="text" id="patientName" required>
            </div>
            <div class="form-group">
                <label>性别</label>
                <select id="patientGender" required>
                    <option value="">请选择</option>
                    <option value="男">男</option>
                    <option value="女">女</option>
                </select>
            </div>
            <div class="form-group">
                <label>年龄</label>
                <input type="number" id="patientAge" required min="0" max="150">
            </div>
            <div class="form-group">
                <label>手机号</label>
                <input type="tel" id="patientPhone" required pattern="[0-9]{11}" placeholder="请输入11位手机号" title="请输入11位数字的手机号">
            </div>
            <div class="form-group">
                <label>患者放疗部位</label>
                <div style="display: flex; gap: 10px; flex-wrap: wrap;">
                    <button type="button" class="body-part-btn" data-part="头部" onclick="console.log('头部按钮被点击'); try { selectBodyPart(this); } catch(e) { console.error('selectBodyPart错误:', e); }">头部</button>
                    <button type="button" class="body-part-btn" data-part="胸部" onclick="console.log('胸部按钮被点击'); try { selectBodyPart(this); } catch(e) { console.error('selectBodyPart错误:', e); }">胸部</button>
                    <button type="button" class="body-part-btn" data-part="腹部" onclick="console.log('腹部按钮被点击'); try { selectBodyPart(this); } catch(e) { console.error('selectBodyPart错误:', e); }">腹部</button>
                    <button type="button" class="body-part-btn" data-part="肺部" onclick="console.log('肺部按钮被点击'); try { selectBodyPart(this); } catch(e) { console.error('selectBodyPart错误:', e); }">肺部</button>
                    <button type="button" class="body-part-btn" data-part="四肢" onclick="console.log('四肢按钮被点击'); try { selectBodyPart(this); } catch(e) { console.error('selectBodyPart错误:', e); }">四肢</button>
                </div>
                <input type="hidden" id="selectedBodyPart" required>
            </div>
            <div class="form-group" id="medicalAdviceGroup" style="display: none;">
                <label>医嘱信息</label>
                <textarea id="medicalAdvice" rows="4" required></textarea>
            </div>
            <button type="submit" class="btn-submit" id="patientRegisterBtn">登记</button>
        </form>
    `;
    console.log('准备调用showModal');
    system.showModal(content);
    console.log('showModal调用完成');

    document.getElementById('patientRegistrationForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        console.log('表单提交事件触发');
        
        const submitBtn = document.getElementById('patientRegisterBtn');
        if (submitBtn.disabled) return;
        
        const patientName = document.getElementById('patientName').value.trim();
        const patientPhone = document.getElementById('patientPhone').value.trim();
        const patientAge = parseInt(document.getElementById('patientAge').value);
        const patientBodyPart = document.getElementById('selectedBodyPart').value;
        
        const duplicatePatients = system.patients.filter(p => {
            if (p.name !== patientName) return false;
            const phoneMatch = patientPhone && p.phone === patientPhone;
            const ageMatch = p.age === patientAge;
            const bodyPartMatch = p.bodyPart === patientBodyPart;
            return phoneMatch || ageMatch || bodyPartMatch;
        });
        
        if (duplicatePatients.length > 0) {
            const duplicateList = duplicatePatients.map(p => {
                const matchReason = [];
                if (patientPhone && p.phone === patientPhone) matchReason.push('手机号相同');
                if (p.age === patientAge) matchReason.push('年龄相同');
                if (p.bodyPart === patientBodyPart) matchReason.push('放疗部位相同');
                return `${p.name} (${p.id}) - ${matchReason.join('、')} - 状态: ${p.status}`;
            }).join('\n');
            
            const confirmMsg = `检测到可能重复的患者:\n\n${duplicateList}\n\n是否仍要继续登记？`;
            if (!confirm(confirmMsg)) {
                return;
            }
        }
        
        const patient = {
            id: system.generateId('P'),
            name: patientName,
            gender: document.getElementById('patientGender').value,
            age: patientAge,
            phone: patientPhone,
            diagnosis: document.getElementById('patientDiagnosis')?.value || '',
            bodyPart: patientBodyPart,
            medicalAdvice: document.getElementById('medicalAdvice').value,
            registrationDate: new Date().toISOString().split('T')[0],
            status: '待靶区',
            doctorId: system.currentUser ? system.currentUser.id : null,
            doctorName: system.currentUser ? system.currentUser.username : null
        };
        console.log('患者数据:', patient);
        
        system.patients.push(patient);
        
        try {
            const db = window.db;
            if (db && db.patients) {
                await db.patients.create({
                    id: patient.id,
                    name: patient.name,
                    gender: patient.gender,
                    age: patient.age,
                    phone: patient.phone,
                    diagnosis: patient.diagnosis,
                    bodyPart: patient.bodyPart,
                    medicalAdvice: patient.medicalAdvice,
                    registrationDate: patient.registrationDate,
                    status: patient.status,
                    doctorId: patient.doctorId,
                    doctorName: patient.doctorName,
                    created_at: new Date().toISOString()
                });
                console.log('患者已保存到云端');
            }
        } catch (error) {
            console.error('保存患者失败:', error);
            submitBtn.disabled = false;
            submitBtn.textContent = '登记';
            alert('保存失败，请重试');
            return;
        }
        
        submitBtn.disabled = false;
        submitBtn.textContent = '登记';
        system.closeModal();
        showDoctorPatients();
    });
}

async function showTargetArea() {
    const currentDoctorId = system.currentUser ? system.currentUser.id : null;
    
    if (!currentDoctorId) {
        const content = `
            <h2>画靶区</h2>
            <div class="alert alert-warning">请先登录</div>
        `;
        system.showModal(content);
        return;
    }
    
    const patientsWithoutTarget = system.patients.filter(p => 
        (p.status === '待靶区' || p.status === '靶区绘制中') &&
        p.doctorId === currentDoctorId
    );
    
    if (patientsWithoutTarget.length === 0) {
        const content = `
            <h2>画靶区</h2>
            <div class="alert alert-info">暂无需要画靶区的患者</div>
        `;
        system.showModal(content);
        return;
    }

    let patientList = patientsWithoutTarget.map(p => `
        <div class="info-card">
            <h3>${p.name} (${p.id})</h3>
            <div class="info-row">
                <span class="info-label">诊断:</span>
                <span class="info-value">${p.diagnosis}</span>
            </div>
            <div class="info-row">
                <span class="info-label">状态:</span>
                <span class="info-value"><span class="status-badge status-${p.status === '待靶区' ? 'pending' : 'inprogress'}">${p.status}</span></span>
            </div>
            <button class="action-btn" onclick="drawTargetArea('${p.id}')">画靶区</button>
        </div>
    `).join('');

    const content = `
        <h2>画靶区</h2>
        <div>${patientList}</div>
    `;
    system.showModal(content);
}

function drawTargetArea(patientId) {
    const patient = system.patients.find(p => p.id === patientId);
    const content = `
        <h2>画靶区 - ${patient.name}</h2>
        <form id="targetAreaForm">
            <div class="form-group">
                <label>患者放疗部位</label>
                <select id="targetBodyPart" onchange="updateMedicalAdvice(this.value)">
                    <option value="">请选择部位</option>
                    <option value="头部" ${patient.bodyPart === '头部' ? 'selected' : ''}>头部</option>
                    <option value="胸部" ${patient.bodyPart === '胸部' ? 'selected' : ''}>胸部</option>
                    <option value="腹部" ${patient.bodyPart === '腹部' ? 'selected' : ''}>腹部</option>
                    <option value="肺部" ${patient.bodyPart === '肺部' ? 'selected' : ''}>肺部</option>
                    <option value="四肢" ${patient.bodyPart === '四肢' ? 'selected' : ''}>四肢</option>
                </select>
            </div>
            <div class="form-group">
                <label>医嘱信息</label>
                <textarea id="targetMedicalAdvice" rows="4">${patient.medicalAdvice || ''}</textarea>
            </div>
            <div class="form-group">
                <label>靶区名称</label>
                <input type="text" id="targetName" placeholder="如：GTV、CTV、PTV">
            </div>
            <div class="form-group">
                <label>靶区描述</label>
                <textarea id="targetDescription" placeholder="描述靶区位置和范围"></textarea>
            </div>
            <div class="form-group">
                <label>放疗类型</label>
                <select id="treatmentType" required onchange="toggleCustomTreatmentType()">
                    <option value="">请选择放疗类型</option>
                    <optgroup label="呼吸系统">
                        <option value="肺癌">肺癌</option>
                        <option value="鼻咽癌">鼻咽癌</option>
                        <option value="喉癌">喉癌</option>
                        <option value="口腔癌">口腔癌</option>
                        <option value="扁桃体癌">扁桃体癌</option>
                        <option value="鼻窦癌">鼻窦癌</option>
                    </optgroup>
                    <optgroup label="消化系统">
                        <option value="食管癌">食管癌</option>
                        <option value="胃癌">胃癌</option>
                        <option value="肝癌">肝癌</option>
                        <option value="胆囊癌">胆囊癌</option>
                        <option value="胆管癌">胆管癌</option>
                        <option value="胰腺癌">胰腺癌</option>
                        <option value="结直肠癌">结直肠癌</option>
                        <option value="肛门癌">肛门癌</option>
                        <option value="小肠癌">小肠癌</option>
                    </optgroup>
                    <optgroup label="乳腺及妇科系统">
                        <option value="乳腺癌">乳腺癌</option>
                        <option value="宫颈癌">宫颈癌</option>
                        <option value="子宫内膜癌">子宫内膜癌</option>
                        <option value="卵巢癌">卵巢癌</option>
                        <option value="输卵管癌">输卵管癌</option>
                        <option value="外阴癌">外阴癌</option>
                        <option value="阴道癌">阴道癌</option>
                        <option value="绒毛膜癌">绒毛膜癌</option>
                    </optgroup>
                    <optgroup label="泌尿及男性生殖系统">
                        <option value="肾癌">肾癌</option>
                        <option value="膀胱癌">膀胱癌</option>
                        <option value="前列腺癌">前列腺癌</option>
                        <option value="睾丸癌">睾丸癌</option>
                        <option value="阴茎癌">阴茎癌</option>
                        <option value="输尿管癌">输尿管癌</option>
                    </optgroup>
                    <optgroup label="头颈部">
                        <option value="甲状腺癌">甲状腺癌</option>
                        <option value="唾液腺癌">唾液腺癌</option>
                        <option value="舌癌">舌癌</option>
                        <option value="颊黏膜癌">颊黏膜癌</option>
                    </optgroup>
                    <optgroup label="血液淋巴系统">
                        <option value="白血病">白血病</option>
                        <option value="淋巴瘤">淋巴瘤</option>
                        <option value="多发性骨髓瘤">多发性骨髓瘤</option>
                    </optgroup>
                    <optgroup label="骨骼、软组织">
                        <option value="骨肉瘤">骨肉瘤</option>
                        <option value="软骨肉瘤">软骨肉瘤</option>
                        <option value="软组织肉瘤">软组织肉瘤</option>
                        <option value="尤文肉瘤">尤文肉瘤</option>
                    </optgroup>
                    <optgroup label="神经系统">
                        <option value="脑胶质瘤">脑胶质瘤</option>
                        <option value="脑膜瘤">脑膜瘤</option>
                        <option value="垂体瘤">垂体瘤</option>
                        <option value="脊髓肿瘤">脊髓肿瘤</option>
                    </optgroup>
                    <optgroup label="皮肤及其他">
                        <option value="黑色素瘤">黑色素瘤</option>
                        <option value="基底细胞癌">基底细胞癌</option>
                        <option value="鳞状细胞癌">鳞状细胞癌</option>
                        <option value="恶性胸膜间皮瘤">恶性胸膜间皮瘤</option>
                        <option value="原发灶不明转移癌">原发灶不明转移癌</option>
                    </optgroup>
                    <option value="其他">其他（手动输入）</option>
                </select>
            </div>
            <div class="form-group" id="customTreatmentTypeGroup" style="display: none;">
                <label>自定义放疗类型</label>
                <input type="text" id="customTreatmentType" placeholder="请输入放疗类型">
            </div>
            <div class="form-group">
                <label>治疗方式</label>
                <select id="treatmentMethod" required>
                    <option value="">请选择治疗方式</option>
                    <option value="调强放疗（IMRT）">调强放疗（IMRT）</option>
                    <option value="三维适型（3DCRT）">三维适型（3DCRT）</option>
                    <option value="弧形调强（VM）">弧形调强（VM）</option>
                    <option value="后装">后装</option>
                    <option value="穿刺">穿刺</option>
                    <option value="普放">普放</option>
                    <option value="大分割">大分割</option>
                    <option value="立体定向放射外科（SRS）">立体定向放射外科（SRS）</option>
                </select>
            </div>
            <div class="form-group">
                <label>处方剂量 (Gy)</label>
                <input type="number" id="prescribedDose" required min="0" step="0.1">
            </div>
            <div class="form-group">
                <label>分割次数</label>
                <input type="number" id="fractionCount" required min="1">
            </div>
            <button type="submit" class="btn-submit">保存靶区</button>
        </form>
    `;
    system.showModal(content);

    window.toggleCustomTreatmentType = function() {
        const select = document.getElementById('treatmentType');
        const customGroup = document.getElementById('customTreatmentTypeGroup');
        if (select.value === '其他') {
            customGroup.style.display = 'block';
        } else {
            customGroup.style.display = 'none';
        }
    };

    const doseLimits = {
        '头部': {
            title: '头部放疗剂量限制',
            content: '晶体小于6G, 眼睛小于45G, 脊髓小于40G, 腮腺小于45G, 视神经小于54G, PTV95大于95%剂量'
        },
        '胸部': {
            title: '胸部放疗剂量限制',
            content: '心脏40%小于30G, 肺20%小于28G, 脊髓小于45G, 食管小于50G'
        },
        '腹部': {
            title: '腹部放疗剂量限制',
            content: '肾脏50%小于45G, 肝脏小于40G, 脊髓小于45G, 小肠小于45G'
        },
        '肺部': {
            title: '肺部放疗剂量限制',
            content: '全肺体积小于28G, 脊髓小于45G, 食管小于54G'
        },
        '四肢': {
            title: '四肢放疗剂量限制',
            content: '关节小于50G, 骨骼小于30G, 脊髓小于45G'
        }
    };

    window.updateMedicalAdvice = function(bodyPart) {
        const limit = doseLimits[bodyPart];
        if (limit) {
            document.getElementById('targetMedicalAdvice').value = `${limit.title}\n\n${limit.content}`;
        }
    };

    document.getElementById('targetAreaForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        
        let treatmentType = document.getElementById('treatmentType').value;
        if (treatmentType === '其他') {
            treatmentType = document.getElementById('customTreatmentType').value || '其他';
        }
        
        patient.targetArea = {
            name: document.getElementById('targetName').value,
            description: document.getElementById('targetDescription').value,
            prescribedDose: parseFloat(document.getElementById('prescribedDose').value),
            fractionCount: parseInt(document.getElementById('fractionCount').value),
            treatmentType: treatmentType,
            treatmentMethod: document.getElementById('treatmentMethod').value,
            completedDate: new Date().toISOString().split('T')[0]
        };
        patient.status = '待计划';
        
        // 只更新患者数据到 Supabase
        try {
            const db = window.db;
            if (db && db.patients) {
                await db.patients.update(patient.id, {
                    targetArea: JSON.stringify(patient.targetArea),
                    status: patient.status
                });
                console.log('靶区信息已保存到云端');
            }
        } catch (error) {
            console.error('保存靶区失败:', error);
        }
        
        system.closeModal();
        showTargetArea();
    });
}

function showDoctorStatistics() {
    const patients = system.patients;
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();
    
    // 总患者数
    const totalPatients = patients.length;
    
    // 性别统计
    const maleCount = patients.filter(p => p.gender === '男').length;
    const femaleCount = patients.filter(p => p.gender === '女').length;
    
    // 治疗部位统计
    const bodyPartStats = {};
    patients.forEach(p => {
        const part = p.bodyPart || p.radiotherapySite || '未知';
        bodyPartStats[part] = (bodyPartStats[part] || 0) + 1;
    });
    
    // 治疗类型统计（根据诊断）
    const diagnosisStats = {};
    patients.forEach(p => {
        const diag = p.diagnosis || '未知';
        diagnosisStats[diag] = (diagnosisStats[diag] || 0) + 1;
    });
    
    // 治疗方式统计
    const treatmentMethodStats = {};
    patients.forEach(p => {
        let method = '未知';
        if (p.targetArea) {
            let targetArea = p.targetArea;
            if (typeof targetArea === 'string') {
                try { targetArea = JSON.parse(targetArea); } catch(e) {}
            }
            if (targetArea && targetArea.treatmentMethod) {
                method = targetArea.treatmentMethod;
            }
        }
        treatmentMethodStats[method] = (treatmentMethodStats[method] || 0) + 1;
    });
    
    // 月统计
    const monthlyStats = {};
    for (let i = 0; i < 12; i++) {
        monthlyStats[i] = 0;
    }
    patients.forEach(p => {
        if (p.registrationDate) {
            const date = new Date(p.registrationDate);
            if (date.getFullYear() === currentYear) {
                monthlyStats[date.getMonth()]++;
            }
        }
    });
    
    // 年统计
    const yearlyStats = {};
    patients.forEach(p => {
        if (p.registrationDate) {
            const year = new Date(p.registrationDate).getFullYear();
            yearlyStats[year] = (yearlyStats[year] || 0) + 1;
        }
    });
    
    // 当月患者列表
    const currentMonthPatients = patients.filter(p => {
        if (!p.registrationDate) return false;
        const date = new Date(p.registrationDate);
        return date.getFullYear() === currentYear && date.getMonth() === currentMonth;
    });
    
    // 生成治疗部位统计HTML
    const maxBodyPartCount = Math.max(...Object.values(bodyPartStats), 1);
    let bodyPartHTML = Object.entries(bodyPartStats)
        .sort((a, b) => b[1] - a[1])
        .map(([part, count]) => `
            <div style="margin-bottom: 8px;">
                <div style="display: flex; justify-content: space-between; margin-bottom: 2px;">
                    <span style="font-size: 12px;">${part}</span>
                    <span style="font-size: 12px; font-weight: bold;">${count}人</span>
                </div>
                <div style="background: #e0e0e0; border-radius: 4px; height: 16px; overflow: hidden;">
                    <div style="background: linear-gradient(90deg, #4CAF50, #81C784); height: 100%; width: ${(count/maxBodyPartCount)*100}%; border-radius: 4px; transition: width 0.5s;"></div>
                </div>
            </div>
        `).join('');
    
    // 生成治疗类型统计HTML
    const maxDiagnosisCount = Math.max(...Object.values(diagnosisStats), 1);
    let diagnosisHTML = Object.entries(diagnosisStats)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([diag, count]) => `
            <div style="margin-bottom: 8px;">
                <div style="display: flex; justify-content: space-between; margin-bottom: 2px;">
                    <span style="font-size: 12px;">${diag.length > 10 ? diag.substring(0, 10) + '...' : diag}</span>
                    <span style="font-size: 12px; font-weight: bold;">${count}人</span>
                </div>
                <div style="background: #e0e0e0; border-radius: 4px; height: 16px; overflow: hidden;">
                    <div style="background: linear-gradient(90deg, #2196F3, #64B5F6); height: 100%; width: ${(count/maxDiagnosisCount)*100}%; border-radius: 4px; transition: width 0.5s;"></div>
                </div>
            </div>
        `).join('');
    
    // 生成治疗方式统计HTML
    const maxMethodCount = Math.max(...Object.values(treatmentMethodStats), 1);
    let treatmentMethodHTML = Object.entries(treatmentMethodStats)
        .sort((a, b) => b[1] - a[1])
        .map(([method, count]) => `
            <div style="margin-bottom: 8px;">
                <div style="display: flex; justify-content: space-between; margin-bottom: 2px;">
                    <span style="font-size: 12px;">${method}</span>
                    <span style="font-size: 12px; font-weight: bold;">${count}人</span>
                </div>
                <div style="background: #e0e0e0; border-radius: 4px; height: 16px; overflow: hidden;">
                    <div style="background: linear-gradient(90deg, #9C27B0, #BA68C8); height: 100%; width: ${(count/maxMethodCount)*100}%; border-radius: 4px; transition: width 0.5s;"></div>
                </div>
            </div>
        `).join('');
    
    // 生成月统计HTML（条形图）
    const maxMonthCount = Math.max(...Object.values(monthlyStats), 1);
    const monthNames = ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月'];
    let monthlyHTML = `
        <div style="display: flex; align-items: flex-end; justify-content: space-between; height: 120px; padding: 10px 0;">
            ${Object.entries(monthlyStats).map(([month, count]) => `
                <div style="display: flex; flex-direction: column; align-items: center; flex: 1;">
                    <span style="font-size: 10px; color: #666; margin-bottom: 2px;">${count}</span>
                    <div style="background: linear-gradient(180deg, #ff9800, #ffb74d); width: 20px; height: ${Math.max(count/maxMonthCount*80, 2)}px; border-radius: 3px 3px 0 0; transition: height 0.5s;"></div>
                    <span style="font-size: 9px; color: #999; margin-top: 4px;">${monthNames[parseInt(month)].replace('月', '')}</span>
                </div>
            `).join('')}
        </div>
    `;
    
    // 生成年统计HTML
    let yearlyHTML = Object.entries(yearlyStats)
        .sort((a, b) => b[0] - a[0])
        .map(([year, count]) => `
            <div class="info-row">
                <span class="info-label">${year}年</span>
                <span class="info-value">${count} 人</span>
            </div>
        `).join('');
    
    // 性别比例饼图
    const total = maleCount + femaleCount;
    const malePercent = total > 0 ? Math.round((maleCount / total) * 100) : 0;
    const femalePercent = total > 0 ? Math.round((femaleCount / total) * 100) : 0;
    const maleDeg = total > 0 ? (maleCount / total) * 360 : 0;
    
    const genderPieChart = `
        <div style="display: flex; align-items: center; justify-content: center; gap: 30px;">
            <div style="width: 100px; height: 100px; border-radius: 50%; background: conic-gradient(#2196F3 0deg ${maleDeg}deg, #E91E63 ${maleDeg}deg 360deg); box-shadow: 0 2px 8px rgba(0,0,0,0.1);"></div>
            <div style="text-align: left;">
                <div style="display: flex; align-items: center; margin-bottom: 8px;">
                    <div style="width: 16px; height: 16px; background: #2196F3; border-radius: 3px; margin-right: 8px;"></div>
                    <span>男 ${maleCount}人 (${malePercent}%)</span>
                </div>
                <div style="display: flex; align-items: center;">
                    <div style="width: 16px; height: 16px; background: #E91E63; border-radius: 3px; margin-right: 8px;"></div>
                    <span>女 ${femaleCount}人 (${femalePercent}%)</span>
                </div>
            </div>
        </div>
    `;
    
    // 当月患者列表HTML
    let currentMonthListHTML = currentMonthPatients.length > 0 
        ? currentMonthPatients.map(p => {
            let treatmentMethod = '-';
            if (p.targetArea) {
                let targetArea = p.targetArea;
                if (typeof targetArea === 'string') {
                    try { targetArea = JSON.parse(targetArea); } catch(e) {}
                }
                if (targetArea && targetArea.treatmentMethod) {
                    treatmentMethod = targetArea.treatmentMethod;
                }
            }
            return `
            <tr style="border-bottom: 1px solid #eee;">
                <td style="padding: 8px;">${p.name}</td>
                <td style="padding: 8px;">${p.age || '-'}</td>
                <td style="padding: 8px;">${treatmentMethod}</td>
                <td style="padding: 8px;">${p.bodyPart || p.radiotherapySite || '-'}</td>
                <td style="padding: 8px;">${p.registrationDate || '-'}</td>
            </tr>
        `}).join('')
        : '<tr><td colspan="5" style="text-align: center; padding: 20px; color: #666;">本月暂无新增患者</td></tr>';
    
    const content = `
        <style>
            .stats-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 15px; margin-bottom: 20px; }
            @media (max-width: 600px) {
                .stats-grid { grid-template-columns: 1fr; }
            }
            .export-btn { padding: 8px 16px; margin: 5px; border: none; border-radius: 6px; cursor: pointer; font-size: 13px; transition: all 0.2s; }
            .export-btn:hover { transform: translateY(-2px); box-shadow: 0 2px 8px rgba(0,0,0,0.2); }
        </style>
        <h2>📈 医生工作统计</h2>
        
        <div class="info-card" style="margin-bottom: 20px; background: #f5f5f5;">
            <h3 style="margin-bottom: 10px;">📤 导出统计报告</h3>
            <div style="display: flex; flex-wrap: nowrap; gap: 8px; overflow-x: auto;">
                <button class="export-btn" style="background: #4CAF50; color: white; white-space: nowrap;" onclick="exportToExcel()">
                    📊 导出Excel
                </button>
                <button class="export-btn" style="background: #f44336; color: white; white-space: nowrap;" onclick="exportToPDF()">
                    📄 导出PDF
                </button>
                <button class="export-btn" style="background: #2196F3; color: white; white-space: nowrap;" onclick="exportToText()">
                    📝 导出文本
                </button>
                <button class="export-btn" style="background: #9C27B0; color: white; white-space: nowrap;" onclick="exportToImage()">
                    🖼️ 保存到相册
                </button>
            </div>
        </div>
        
        <div class="stats-grid">
            <div class="info-card" style="text-align: center; background: linear-gradient(135deg, #e3f2fd, #bbdefb);">
                <h3 style="color: #1565c0; margin-bottom: 10px;">总患者数</h3>
                <p style="font-size: 48px; font-weight: bold; color: #1565c0; margin: 0;">${totalPatients}</p>
                <p style="color: #666; font-size: 12px; margin-top: 5px;">累计登记患者</p>
            </div>
            <div class="info-card" style="background: linear-gradient(135deg, #fce4ec, #f8bbd9);">
                <h3 style="color: #c2185b; margin-bottom: 15px; text-align: center;">性别比例</h3>
                ${genderPieChart}
            </div>
        </div>
        
        <div class="stats-grid">
            <div class="info-card">
                <h3>🏥 治疗部位统计</h3>
                ${bodyPartHTML || '<p style="color: #666;">暂无数据</p>'}
            </div>
            <div class="info-card">
                <h3>📋 治疗类型统计 (Top 5)</h3>
                ${diagnosisHTML || '<p style="color: #666;">暂无数据</p>'}
            </div>
        </div>
        
        <div class="info-card" style="margin-bottom: 20px;">
            <h3>💉 治疗方式统计</h3>
            ${treatmentMethodHTML || '<p style="color: #666;">暂无数据</p>'}
        </div>
        
        <div class="info-card" style="margin-bottom: 20px;">
            <h3>📅 ${currentYear}年月度统计</h3>
            ${monthlyHTML}
        </div>
        
        <div class="stats-grid">
            <div class="info-card">
                <h3>📊 年度统计</h3>
                ${yearlyHTML || '<p style="color: #666;">暂无数据</p>'}
            </div>
            <div class="info-card">
                <h3>📈 本月概况</h3>
                <div style="text-align: center; padding: 20px;">
                    <p style="font-size: 36px; font-weight: bold; color: #ff9800; margin: 0;">${currentMonthPatients.length}</p>
                    <p style="color: #666; margin-top: 5px;">${currentYear}年${currentMonth + 1}月新增患者</p>
                </div>
            </div>
        </div>
        
        <div class="info-card">
            <h3>📋 ${currentYear}年${currentMonth + 1}月新增患者 (${currentMonthPatients.length}人)</h3>
            <table style="width: 100%; border-collapse: collapse;">
                <thead>
                    <tr style="background: #f5f5f5;">
                        <th style="padding: 10px; text-align: left;">姓名</th>
                        <th style="padding: 10px; text-align: left;">年龄</th>
                        <th style="padding: 10px; text-align: left;">治疗方式</th>
                        <th style="padding: 10px; text-align: left;">治疗部位</th>
                        <th style="padding: 10px; text-align: left;">登记时间</th>
                    </tr>
                </thead>
                <tbody>
                    ${currentMonthListHTML}
                </tbody>
            </table>
        </div>
    `;
    
    system.showModal(content);
}

function exportToExcel() {
    const patients = system.patients;
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();
    
    let csvContent = '\uFEFF';
    csvContent += '医生工作统计报告\n';
    csvContent += `导出时间: ${now.toLocaleString()}\n\n`;
    
    csvContent += '基本统计\n';
    csvContent += '项目,数量\n';
    csvContent += `总患者数,${patients.length}\n`;
    csvContent += `男性患者,${patients.filter(p => p.gender === '男').length}\n`;
    csvContent += `女性患者,${patients.filter(p => p.gender === '女').length}\n\n`;
    
    csvContent += '治疗部位统计\n';
    csvContent += '部位,人数\n';
    const bodyPartStats = {};
    patients.forEach(p => {
        const part = p.bodyPart || '未知';
        bodyPartStats[part] = (bodyPartStats[part] || 0) + 1;
    });
    Object.entries(bodyPartStats).forEach(([part, count]) => {
        csvContent += `${part},${count}\n`;
    });
    csvContent += '\n';
    
    csvContent += '治疗方式统计\n';
    csvContent += '方式,人数\n';
    const methodStats = {};
    patients.forEach(p => {
        let method = '未知';
        if (p.targetArea) {
            let ta = p.targetArea;
            if (typeof ta === 'string') try { ta = JSON.parse(ta); } catch(e) {}
            if (ta && ta.treatmentMethod) method = ta.treatmentMethod;
        }
        methodStats[method] = (methodStats[method] || 0) + 1;
    });
    Object.entries(methodStats).forEach(([method, count]) => {
        csvContent += `${method},${count}\n`;
    });
    csvContent += '\n';
    
    csvContent += `${currentYear}年${currentMonth + 1}月新增患者列表\n`;
    csvContent += '姓名,年龄,性别,治疗方式,治疗部位,登记时间\n';
    patients.filter(p => {
        if (!p.registrationDate) return false;
        const d = new Date(p.registrationDate);
        return d.getFullYear() === currentYear && d.getMonth() === currentMonth;
    }).forEach(p => {
        let method = '-';
        if (p.targetArea) {
            let ta = p.targetArea;
            if (typeof ta === 'string') try { ta = JSON.parse(ta); } catch(e) {}
            if (ta && ta.treatmentMethod) method = ta.treatmentMethod;
        }
        csvContent += `${p.name},${p.age || '-'},${p.gender || '-'},${method},${p.bodyPart || '-'},${p.registrationDate}\n`;
    });
    
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `医生工作统计_${currentYear}年${currentMonth + 1}月.csv`;
    link.click();
    
    alert('Excel文件已导出！');
}

function exportToPDF() {
    const patients = system.patients;
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();
    
    const printContent = `
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="UTF-8">
            <title>医生工作统计报告</title>
            <style>
                body { font-family: 'Microsoft YaHei', sans-serif; padding: 20px; }
                h1 { color: #333; border-bottom: 2px solid #4CAF50; padding-bottom: 10px; }
                h2 { color: #666; margin-top: 30px; }
                table { width: 100%; border-collapse: collapse; margin: 15px 0; }
                th, td { border: 1px solid #ddd; padding: 10px; text-align: left; }
                th { background: #4CAF50; color: white; }
                tr:nth-child(even) { background: #f9f9f9; }
                .stat-box { display: inline-block; width: 150px; text-align: center; padding: 20px; margin: 10px; background: #f5f5f5; border-radius: 10px; }
                .stat-number { font-size: 36px; font-weight: bold; color: #4CAF50; }
                .stat-label { color: #666; margin-top: 5px; }
            </style>
        </head>
        <body>
            <h1>📈 医生工作统计报告</h1>
            <p>导出时间: ${now.toLocaleString()}</p>
            
            <h2>📊 基本统计</h2>
            <div class="stat-box">
                <div class="stat-number">${patients.length}</div>
                <div class="stat-label">总患者数</div>
            </div>
            <div class="stat-box">
                <div class="stat-number">${patients.filter(p => p.gender === '男').length}</div>
                <div class="stat-label">男性患者</div>
            </div>
            <div class="stat-box">
                <div class="stat-number">${patients.filter(p => p.gender === '女').length}</div>
                <div class="stat-label">女性患者</div>
            </div>
            
            <h2>🏥 治疗部位统计</h2>
            <table>
                <tr><th>部位</th><th>人数</th></tr>
                ${Object.entries(patients.reduce((acc, p) => {
                    const part = p.bodyPart || '未知';
                    acc[part] = (acc[part] || 0) + 1;
                    return acc;
                }, {})).map(([part, count]) => `<tr><td>${part}</td><td>${count}</td></tr>`).join('')}
            </table>
            
            <h2>📋 ${currentYear}年${currentMonth + 1}月新增患者</h2>
            <table>
                <tr><th>姓名</th><th>年龄</th><th>性别</th><th>治疗部位</th><th>登记时间</th></tr>
                ${patients.filter(p => {
                    if (!p.registrationDate) return false;
                    const d = new Date(p.registrationDate);
                    return d.getFullYear() === currentYear && d.getMonth() === currentMonth;
                }).map(p => `<tr>
                    <td>${p.name}</td><td>${p.age || '-'}</td><td>${p.gender || '-'}</td>
                    <td>${p.bodyPart || '-'}</td><td>${p.registrationDate}</td>
                </tr>`).join('')}
            </table>
        </body>
        </html>
    `;
    
    const printWindow = window.open('', '_blank');
    printWindow.document.write(printContent);
    printWindow.document.close();
    printWindow.print();
    
    alert('PDF打印窗口已打开，请使用浏览器的"另存为PDF"功能保存！');
}

function exportToText() {
    const patients = system.patients;
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();
    
    let textContent = '═══════════════════════════════════════\n';
    textContent += '        医生工作统计报告\n';
    textContent += '═══════════════════════════════════════\n\n';
    textContent += `导出时间: ${now.toLocaleString()}\n\n`;
    
    textContent += '【基本统计】\n';
    textContent += `  总患者数: ${patients.length} 人\n`;
    textContent += `  男性患者: ${patients.filter(p => p.gender === '男').length} 人\n`;
    textContent += `  女性患者: ${patients.filter(p => p.gender === '女').length} 人\n\n`;
    
    textContent += '【治疗部位统计】\n';
    const bodyPartStats = {};
    patients.forEach(p => {
        const part = p.bodyPart || '未知';
        bodyPartStats[part] = (bodyPartStats[part] || 0) + 1;
    });
    Object.entries(bodyPartStats).forEach(([part, count]) => {
        textContent += `  ${part}: ${count} 人\n`;
    });
    textContent += '\n';
    
    textContent += `【${currentYear}年${currentMonth + 1}月新增患者】\n`;
    const monthPatients = patients.filter(p => {
        if (!p.registrationDate) return false;
        const d = new Date(p.registrationDate);
        return d.getFullYear() === currentYear && d.getMonth() === currentMonth;
    });
    monthPatients.forEach(p => {
        textContent += `  ${p.name} | ${p.age || '-'}岁 | ${p.gender || '-'} | ${p.bodyPart || '-'} | ${p.registrationDate}\n`;
    });
    
    textContent += '\n═══════════════════════════════════════\n';
    textContent += '        放疗流程管理系统\n';
    textContent += '═══════════════════════════════════════\n';
    
    const blob = new Blob([textContent], { type: 'text/plain;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `医生工作统计_${currentYear}年${currentMonth + 1}月.txt`;
    link.click();
    
    alert('文本文件已导出！');
}

function exportToImage() {
    const patients = system.patients;
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();
    
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    
    canvas.width = 800;
    canvas.height = 1600;
    
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    ctx.fillStyle = '#1565c0';
    ctx.fillRect(0, 0, canvas.width, 60);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 28px Microsoft YaHei';
    ctx.fillText('📈 医生工作统计报告', 20, 40);
    
    ctx.font = '14px Microsoft YaHei';
    ctx.fillStyle = '#666666';
    ctx.fillText(`导出时间: ${now.toLocaleString()}`, 20, 85);
    
    ctx.fillStyle = '#e3f2fd';
    ctx.fillRect(20, 110, 370, 100);
    ctx.fillStyle = '#1565c0';
    ctx.font = 'bold 48px Microsoft YaHei';
    ctx.fillText(`${patients.length}`, 180, 165);
    ctx.font = '14px Microsoft YaHei';
    ctx.fillText('总患者数', 165, 195);
    
    ctx.fillStyle = '#fce4ec';
    ctx.fillRect(410, 110, 370, 100);
    const maleCount = patients.filter(p => p.gender === '男').length;
    const femaleCount = patients.filter(p => p.gender === '女').length;
    const total = maleCount + femaleCount;
    const malePercent = total > 0 ? Math.round((maleCount / total) * 100) : 0;
    const femalePercent = total > 0 ? Math.round((femaleCount / total) * 100) : 0;
    ctx.fillStyle = '#c2185b';
    ctx.font = 'bold 24px Microsoft YaHei';
    ctx.fillText(`男 ${maleCount}人 (${malePercent}%)`, 430, 155);
    ctx.fillText(`女 ${femaleCount}人 (${femalePercent}%)`, 430, 190);
    
    ctx.fillStyle = '#333333';
    ctx.font = 'bold 18px Microsoft YaHei';
    ctx.fillText('🏥 治疗部位统计', 20, 250);
    
    const bodyPartStats = {};
    patients.forEach(p => {
        const part = p.bodyPart || '未知';
        bodyPartStats[part] = (bodyPartStats[part] || 0) + 1;
    });
    
    let yPos = 280;
    const maxBodyPartCount = Math.max(...Object.values(bodyPartStats), 1);
    Object.entries(bodyPartStats).slice(0, 6).forEach(([part, count]) => {
        ctx.fillStyle = '#666666';
        ctx.font = '14px Microsoft YaHei';
        ctx.fillText(part, 30, yPos);
        
        ctx.fillStyle = '#e0e0e0';
        ctx.fillRect(150, yPos - 15, 300, 20);
        ctx.fillStyle = '#4CAF50';
        ctx.fillRect(150, yPos - 15, (count / maxBodyPartCount) * 300, 20);
        
        ctx.fillStyle = '#333333';
        ctx.fillText(`${count}人`, 460, yPos);
        yPos += 30;
    });
    
    ctx.fillStyle = '#333333';
    ctx.font = 'bold 18px Microsoft YaHei';
    ctx.fillText('💉 治疗方式统计', 20, yPos + 20);
    yPos += 50;
    
    const methodStats = {};
    patients.forEach(p => {
        let method = '未知';
        if (p.targetArea) {
            let ta = p.targetArea;
            if (typeof ta === 'string') try { ta = JSON.parse(ta); } catch(e) {}
            if (ta && ta.treatmentMethod) method = ta.treatmentMethod;
        }
        methodStats[method] = (methodStats[method] || 0) + 1;
    });
    
    const maxMethodCount = Math.max(...Object.values(methodStats), 1);
    Object.entries(methodStats).slice(0, 5).forEach(([method, count]) => {
        ctx.fillStyle = '#666666';
        ctx.font = '14px Microsoft YaHei';
        const displayName = method.length > 10 ? method.substring(0, 10) + '...' : method;
        ctx.fillText(displayName, 30, yPos);
        
        ctx.fillStyle = '#e0e0e0';
        ctx.fillRect(150, yPos - 15, 300, 20);
        ctx.fillStyle = '#9C27B0';
        ctx.fillRect(150, yPos - 15, (count / maxMethodCount) * 300, 20);
        
        ctx.fillStyle = '#333333';
        ctx.fillText(`${count}人`, 460, yPos);
        yPos += 30;
    });
    
    ctx.fillStyle = '#333333';
    ctx.font = 'bold 18px Microsoft YaHei';
    ctx.fillText(`📅 ${currentYear}年${currentMonth + 1}月新增患者`, 20, yPos + 20);
    yPos += 50;
    
    ctx.fillStyle = '#f5f5f5';
    ctx.fillRect(20, yPos - 5, 760, 30);
    ctx.fillStyle = '#333333';
    ctx.font = 'bold 14px Microsoft YaHei';
    ctx.fillText('姓名', 30, yPos + 15);
    ctx.fillText('年龄', 130, yPos + 15);
    ctx.fillText('性别', 200, yPos + 15);
    ctx.fillText('治疗部位', 270, yPos + 15);
    ctx.fillText('登记时间', 400, yPos + 15);
    
    yPos += 35;
    ctx.font = '14px Microsoft YaHei';
    const monthPatients = patients.filter(p => {
        if (!p.registrationDate) return false;
        const d = new Date(p.registrationDate);
        return d.getFullYear() === currentYear && d.getMonth() === currentMonth;
    }).slice(0, 8);
    
    monthPatients.forEach(p => {
        ctx.fillStyle = '#333333';
        ctx.fillText(p.name, 30, yPos);
        ctx.fillText(String(p.age || '-'), 130, yPos);
        ctx.fillText(p.gender || '-', 200, yPos);
        ctx.fillText((p.bodyPart || '-').substring(0, 6), 270, yPos);
        ctx.fillText(p.registrationDate || '-', 400, yPos);
        yPos += 28;
    });
    
    if (monthPatients.length === 0) {
        ctx.fillStyle = '#666666';
        ctx.fillText('本月暂无新增患者', 300, yPos);
    }
    
    ctx.fillStyle = '#f5f5f5';
    ctx.fillRect(0, canvas.height - 40, canvas.width, 40);
    ctx.fillStyle = '#666666';
    ctx.font = '12px Microsoft YaHei';
    ctx.fillText('放疗流程管理系统', 20, canvas.height - 15);
    ctx.fillText(`第 ${Math.ceil(patients.length / 10)} 页`, canvas.width - 80, canvas.height - 15);
    
    const link = document.createElement('a');
    link.download = `医生工作统计_${currentYear}年${currentMonth + 1}月.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
    
    alert('图片已保存到相册！');
}

function exportPhysicistToExcel() {
    const patients = system.patients;
    const plans = system.plans;
    const physicistName = system.currentUser ? system.currentUser.username : '物理师';
    const currentPhysicistId = system.currentUser ? system.currentUser.id : null;
    const myPlans = plans.filter(p => !currentPhysicistId || p.physicistId === currentPhysicistId);
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();
    
    const completedPlans = myPlans.filter(p => p.status === '已确认' || p.status === '已批准');
    let totalVerifications = 0;
    const myPatientIds = [...new Set(myPlans.map(p => p.patientId))];
    const myPatients = patients.filter(p => myPatientIds.includes(p.id));
    myPatients.forEach(p => { totalVerifications += (p.verificationCount || 0); });
    
    let csvContent = '\uFEFF';
    csvContent += '物理师工作统计报告\n';
    csvContent += `物理师姓名: ${physicistName}\n`;
    csvContent += `导出时间: ${now.toLocaleString()}\n\n`;
    
    csvContent += '基本统计\n';
    csvContent += '项目,数量\n';
    csvContent += `完成计划数,${completedPlans.length}\n`;
    csvContent += `总验证次数,${totalVerifications}\n`;
    csvContent += `本月完成计划,${myPlans.filter(p => {
        if (!p.confirmationDate && !p.creationDate) return false;
        const date = new Date(p.confirmationDate || p.creationDate);
        return date.getFullYear() === currentYear && date.getMonth() === currentMonth;
    }).length}\n`;
    csvContent += `本年完成计划,${myPlans.filter(p => {
        if (!p.confirmationDate && !p.creationDate) return false;
        const date = new Date(p.confirmationDate || p.creationDate);
        return date.getFullYear() === currentYear;
    }).length}\n\n`;
    
    csvContent += '治疗方式统计\n';
    csvContent += '方式,人数\n';
    const methodStats = {};
    myPatients.forEach(p => {
        let ta = p.targetArea;
        if (typeof ta === 'string') try { ta = JSON.parse(ta); } catch(e) {}
        if (ta && ta.treatmentMethod) {
            methodStats[ta.treatmentMethod] = (methodStats[ta.treatmentMethod] || 0) + 1;
        }
    });
    Object.entries(methodStats).forEach(([method, count]) => {
        csvContent += `${method},${count}\n`;
    });
    csvContent += '\n';
    
    csvContent += `${currentYear}年${currentMonth + 1}月完成计划列表\n`;
    csvContent += '患者姓名,治疗方式,验证次数,确认日期\n';
    myPlans.filter(p => {
        if (!p.confirmationDate && !p.creationDate) return false;
        const date = new Date(p.confirmationDate || p.creationDate);
        return date.getFullYear() === currentYear && date.getMonth() === currentMonth;
    }).forEach(plan => {
        const patient = patients.find(pt => pt.id === plan.patientId);
        if (!patient) return;
        let ta = patient.targetArea;
        if (typeof ta === 'string') try { ta = JSON.parse(ta); } catch(e) {}
        csvContent += `${patient.name},${ta?.treatmentMethod || '-'},${patient.verificationCount || 0},${plan.confirmationDate || plan.creationDate || '-'}\n`;
    });
    
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `物理师工作统计_${currentYear}年${currentMonth + 1}月.csv`;
    link.click();
    alert('Excel文件已导出！');
}

function exportPhysicistToPDF() {
    const patients = system.patients;
    const plans = system.plans;
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();
    
    const completedPlans = plans.filter(p => p.status === '已确认' || p.status === '已批准');
    let totalVerifications = 0;
    patients.forEach(p => { totalVerifications += (p.verificationCount || 0); });
    
    const printContent = `
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="UTF-8">
            <title>物理师工作统计报告</title>
            <style>
                body { font-family: 'Microsoft YaHei', sans-serif; padding: 20px; }
                h1 { color: #333; border-bottom: 2px solid #9C27B0; padding-bottom: 10px; }
                h2 { color: #666; margin-top: 30px; }
                table { width: 100%; border-collapse: collapse; margin: 15px 0; }
                th, td { border: 1px solid #ddd; padding: 10px; text-align: left; }
                th { background: #9C27B0; color: white; }
                tr:nth-child(even) { background: #f9f9f9; }
                .stat-box { display: inline-block; width: 150px; text-align: center; padding: 20px; margin: 10px; background: #f5f5f5; border-radius: 10px; }
                .stat-number { font-size: 36px; font-weight: bold; color: #9C27B0; }
                .stat-label { color: #666; margin-top: 5px; }
            </style>
        </head>
        <body>
            <h1>📊 物理师工作统计报告</h1>
            <p>导出时间: ${now.toLocaleString()}</p>
            
            <h2>📊 基本统计</h2>
            <div class="stat-box">
                <div class="stat-number">${completedPlans.length}</div>
                <div class="stat-label">完成计划</div>
            </div>
            <div class="stat-box">
                <div class="stat-number">${totalVerifications}</div>
                <div class="stat-label">验证次数</div>
            </div>
            
            <h2>📋 ${currentYear}年${currentMonth + 1}月完成计划</h2>
            <table>
                <tr><th>患者姓名</th><th>治疗方式</th><th>验证次数</th><th>确认日期</th></tr>
                ${plans.filter(p => {
                    if (!p.confirmationDate && !p.creationDate) return false;
                    const date = new Date(p.confirmationDate || p.creationDate);
                    return date.getFullYear() === currentYear && date.getMonth() === currentMonth;
                }).map(plan => {
                    const patient = patients.find(pt => pt.id === plan.patientId);
                    if (!patient) return '';
                    let ta = patient.targetArea;
                    if (typeof ta === 'string') try { ta = JSON.parse(ta); } catch(e) {}
                    return `<tr>
                        <td>${patient.name}</td>
                        <td>${ta?.treatmentMethod || '-'}</td>
                        <td>${patient.verificationCount || 0}</td>
                        <td>${plan.confirmationDate || plan.creationDate || '-'}</td>
                    </tr>`;
                }).join('')}
            </table>
        </body>
        </html>
    `;
    
    const printWindow = window.open('', '_blank');
    printWindow.document.write(printContent);
    printWindow.document.close();
    printWindow.print();
    alert('PDF打印窗口已打开！');
}

function exportPhysicistToText() {
    const patients = system.patients;
    const plans = system.plans;
    const physicistName = system.currentUser ? system.currentUser.username : '物理师';
    const currentPhysicistId = system.currentUser ? system.currentUser.id : null;
    const myPlans = plans.filter(p => !currentPhysicistId || p.physicistId === currentPhysicistId);
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();
    
    const completedPlans = myPlans.filter(p => p.status === '已确认' || p.status === '已批准');
    let totalVerifications = 0;
    const myPatientIds = [...new Set(myPlans.map(p => p.patientId))];
    const myPatients = patients.filter(p => myPatientIds.includes(p.id));
    myPatients.forEach(p => { totalVerifications += (p.verificationCount || 0); });
    
    let textContent = '═══════════════════════════════════════\n';
    textContent += '        物理师工作统计报告\n';
    textContent += '═══════════════════════════════════════\n\n';
    textContent += `物理师姓名: ${physicistName}\n`;
    textContent += `导出时间: ${now.toLocaleString()}\n\n`;
    
    textContent += '【基本统计】\n';
    textContent += `  完成计划数: ${completedPlans.length} 个\n`;
    textContent += `  总验证次数: ${totalVerifications} 次\n\n`;
    
    textContent += `【${currentYear}年${currentMonth + 1}月完成计划】\n`;
    myPlans.filter(p => {
        if (!p.confirmationDate && !p.creationDate) return false;
        const date = new Date(p.confirmationDate || p.creationDate);
        return date.getFullYear() === currentYear && date.getMonth() === currentMonth;
    }).forEach(plan => {
        const patient = patients.find(pt => pt.id === plan.patientId);
        if (!patient) return;
        let ta = patient.targetArea;
        if (typeof ta === 'string') try { ta = JSON.parse(ta); } catch(e) {}
        textContent += `  ${patient.name} | ${ta?.treatmentMethod || '-'} | 验证${patient.verificationCount || 0}次 | ${plan.confirmationDate || plan.creationDate || '-'}\n`;
    });
    
    textContent += '\n═══════════════════════════════════════\n';
    textContent += '        放疗流程管理系统\n';
    textContent += '═══════════════════════════════════════\n';
    
    const blob = new Blob([textContent], { type: 'text/plain;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `物理师工作统计_${currentYear}年${currentMonth + 1}月.txt`;
    link.click();
    alert('文本文件已导出！');
}

function exportPhysicistToImage() {
    const patients = system.patients;
    const plans = system.plans;
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();
    
    const completedPlans = plans.filter(p => p.status === '已确认' || p.status === '已批准');
    let totalVerifications = 0;
    patients.forEach(p => { totalVerifications += (p.verificationCount || 0); });
    
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    canvas.width = 800;
    canvas.height = 1200;
    
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    ctx.fillStyle = '#9C27B0';
    ctx.fillRect(0, 0, canvas.width, 60);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 28px Microsoft YaHei';
    ctx.fillText('📊 物理师工作统计报告', 20, 40);
    
    ctx.font = '14px Microsoft YaHei';
    ctx.fillStyle = '#666666';
    ctx.fillText(`导出时间: ${now.toLocaleString()}`, 20, 85);
    
    ctx.fillStyle = '#e8f5e9';
    ctx.fillRect(20, 110, 370, 100);
    ctx.fillStyle = '#2e7d32';
    ctx.font = 'bold 48px Microsoft YaHei';
    ctx.fillText(`${completedPlans.length}`, 180, 165);
    ctx.font = '14px Microsoft YaHei';
    ctx.fillText('完成计划', 165, 195);
    
    ctx.fillStyle = '#fff3e0';
    ctx.fillRect(410, 110, 370, 100);
    ctx.fillStyle = '#e65100';
    ctx.font = 'bold 48px Microsoft YaHei';
    ctx.fillText(`${totalVerifications}`, 570, 165);
    ctx.font = '14px Microsoft YaHei';
    ctx.fillText('验证次数', 555, 195);
    
    ctx.fillStyle = '#333333';
    ctx.font = 'bold 18px Microsoft YaHei';
    ctx.fillText(`📋 ${currentYear}年${currentMonth + 1}月完成计划`, 20, 250);
    
    ctx.fillStyle = '#f5f5f5';
    ctx.fillRect(20, 270, 760, 30);
    ctx.fillStyle = '#333333';
    ctx.font = 'bold 14px Microsoft YaHei';
    ctx.fillText('患者姓名', 30, 290);
    ctx.fillText('治疗方式', 200, 290);
    ctx.fillText('验证次数', 400, 290);
    ctx.fillText('确认日期', 550, 290);
    
    let yPos = 310;
    ctx.font = '14px Microsoft YaHei';
    const monthPlans = plans.filter(p => {
        if (!p.confirmationDate && !p.creationDate) return false;
        const date = new Date(p.confirmationDate || p.creationDate);
        return date.getFullYear() === currentYear && date.getMonth() === currentMonth;
    }).slice(0, 10);
    
    monthPlans.forEach(plan => {
        const patient = patients.find(pt => pt.id === plan.patientId);
        if (!patient) return;
        let ta = patient.targetArea;
        if (typeof ta === 'string') try { ta = JSON.parse(ta); } catch(e) {}
        ctx.fillStyle = '#333333';
        ctx.fillText(patient.name, 30, yPos);
        ctx.fillText((ta?.treatmentMethod || '-').substring(0, 8), 200, yPos);
        ctx.fillText(String(patient.verificationCount || 0), 420, yPos);
        ctx.fillText(plan.confirmationDate || plan.creationDate || '-', 550, yPos);
        yPos += 28;
    });
    
    ctx.fillStyle = '#f5f5f5';
    ctx.fillRect(0, canvas.height - 40, canvas.width, 40);
    ctx.fillStyle = '#666666';
    ctx.font = '12px Microsoft YaHei';
    ctx.fillText('放疗流程管理系统', 20, canvas.height - 15);
    
    const link = document.createElement('a');
    link.download = `物理师工作统计_${currentYear}年${currentMonth + 1}月.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
    alert('图片已保存到相册！');
}

function exportTechnicianToExcel() {
    const patients = system.patients;
    const schedules = system.schedules;
    const treatmentRecords = system.treatmentRecords;
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();
    
    const completedPatients = patients.filter(p => {
        const schedule = schedules.find(s => s.patientId === p.id);
        return schedule && schedule.status === '已完成';
    });
    
    let csvContent = '\uFEFF';
    csvContent += '技师工作统计报告\n';
    csvContent += `导出时间: ${now.toLocaleString()}\n\n`;
    
    csvContent += '基本统计\n';
    csvContent += '项目,数量\n';
    csvContent += `总治疗次数,${treatmentRecords.length}\n`;
    csvContent += `疗程完成患者,${completedPatients.length}\n`;
    csvContent += `本月治疗次数,${treatmentRecords.filter(r => {
        if (!r.treatmentDate && !r.created_at) return false;
        const dateStr = r.treatmentDate || r.created_at;
        const date = new Date(dateStr);
        return date.getFullYear() === currentYear && date.getMonth() === currentMonth;
    }).length}\n`;
    csvContent += `今日治疗次数,${treatmentRecords.filter(r => {
        const today = now.toISOString().split('T')[0];
        return r.treatmentDate === today || (r.created_at && r.created_at.split('T')[0] === today);
    }).length}\n\n`;
    
    csvContent += '近7日治疗统计\n';
    csvContent += '日期,次数\n';
    const dailyStats = {};
    treatmentRecords.forEach(r => {
        const dateStr = r.treatmentDate || (r.created_at ? r.created_at.split('T')[0] : null);
        if (dateStr) dailyStats[dateStr] = (dailyStats[dateStr] || 0) + 1;
    });
    Object.entries(dailyStats).sort((a, b) => b[0].localeCompare(a[0])).slice(0, 7).forEach(([date, count]) => {
        csvContent += `${date},${count}\n`;
    });
    csvContent += '\n';
    
    csvContent += `${currentYear}年${currentMonth + 1}月治疗详情\n`;
    csvContent += '患者姓名,治疗日期,治疗时间,剂量\n';
    treatmentRecords.filter(r => {
        if (!r.treatmentDate && !r.created_at) return false;
        const dateStr = r.treatmentDate || r.created_at;
        const date = new Date(dateStr);
        return date.getFullYear() === currentYear && date.getMonth() === currentMonth;
    }).forEach(record => {
        const patient = patients.find(p => p.id === record.patientId);
        csvContent += `${patient?.name || '-'},${record.treatmentDate || '-'},${record.treatmentTime || '-'},${record.dose || '-'} Gy\n`;
    });
    
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `技师工作统计_${currentYear}年${currentMonth + 1}月.csv`;
    link.click();
    alert('Excel文件已导出！');
}

function exportTechnicianToPDF() {
    const patients = system.patients;
    const schedules = system.schedules;
    const treatmentRecords = system.treatmentRecords;
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();
    
    const completedPatients = patients.filter(p => {
        const schedule = schedules.find(s => s.patientId === p.id);
        return schedule && schedule.status === '已完成';
    });
    
    const printContent = `
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="UTF-8">
            <title>技师工作统计报告</title>
            <style>
                body { font-family: 'Microsoft YaHei', sans-serif; padding: 20px; }
                h1 { color: #333; border-bottom: 2px solid #4CAF50; padding-bottom: 10px; }
                h2 { color: #666; margin-top: 30px; }
                table { width: 100%; border-collapse: collapse; margin: 15px 0; }
                th, td { border: 1px solid #ddd; padding: 10px; text-align: left; }
                th { background: #4CAF50; color: white; }
                tr:nth-child(even) { background: #f9f9f9; }
                .stat-box { display: inline-block; width: 150px; text-align: center; padding: 20px; margin: 10px; background: #f5f5f5; border-radius: 10px; }
                .stat-number { font-size: 36px; font-weight: bold; color: #4CAF50; }
                .stat-label { color: #666; margin-top: 5px; }
            </style>
        </head>
        <body>
            <h1>📊 技师工作统计报告</h1>
            <p>导出时间: ${now.toLocaleString()}</p>
            
            <h2>📊 基本统计</h2>
            <div class="stat-box">
                <div class="stat-number">${treatmentRecords.length}</div>
                <div class="stat-label">总治疗次数</div>
            </div>
            <div class="stat-box">
                <div class="stat-number">${completedPatients.length}</div>
                <div class="stat-label">疗程完成患者</div>
            </div>
            
            <h2>📋 ${currentYear}年${currentMonth + 1}月治疗详情</h2>
            <table>
                <tr><th>患者姓名</th><th>治疗日期</th><th>治疗时间</th><th>剂量</th></tr>
                ${treatmentRecords.filter(r => {
                    if (!r.treatmentDate && !r.created_at) return false;
                    const dateStr = r.treatmentDate || r.created_at;
                    const date = new Date(dateStr);
                    return date.getFullYear() === currentYear && date.getMonth() === currentMonth;
                }).map(record => {
                    const patient = patients.find(p => p.id === record.patientId);
                    return `<tr>
                        <td>${patient?.name || '-'}</td>
                        <td>${record.treatmentDate || '-'}</td>
                        <td>${record.treatmentTime || '-'}</td>
                        <td>${record.dose || '-'} Gy</td>
                    </tr>`;
                }).join('')}
            </table>
        </body>
        </html>
    `;
    
    const printWindow = window.open('', '_blank');
    printWindow.document.write(printContent);
    printWindow.document.close();
    printWindow.print();
    alert('PDF打印窗口已打开！');
}

function exportTechnicianToText() {
    const patients = system.patients;
    const schedules = system.schedules;
    const treatmentRecords = system.treatmentRecords;
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();
    
    const completedPatients = patients.filter(p => {
        const schedule = schedules.find(s => s.patientId === p.id);
        return schedule && schedule.status === '已完成';
    });
    
    let textContent = '═══════════════════════════════════════\n';
    textContent += '        技师工作统计报告\n';
    textContent += '═══════════════════════════════════════\n\n';
    textContent += `导出时间: ${now.toLocaleString()}\n\n`;
    
    textContent += '【基本统计】\n';
    textContent += `  总治疗次数: ${treatmentRecords.length} 次\n`;
    textContent += `  疗程完成患者: ${completedPatients.length} 人\n`;
    textContent += `  今日治疗: ${treatmentRecords.filter(r => {
        const today = now.toISOString().split('T')[0];
        return r.treatmentDate === today || (r.created_at && r.created_at.split('T')[0] === today);
    }).length} 次\n\n`;
    
    textContent += '【近7日治疗统计】\n';
    const dailyStats = {};
    treatmentRecords.forEach(r => {
        const dateStr = r.treatmentDate || (r.created_at ? r.created_at.split('T')[0] : null);
        if (dateStr) dailyStats[dateStr] = (dailyStats[dateStr] || 0) + 1;
    });
    Object.entries(dailyStats).sort((a, b) => b[0].localeCompare(a[0])).slice(0, 7).forEach(([date, count]) => {
        textContent += `  ${date}: ${count} 次\n`;
    });
    textContent += '\n';
    
    textContent += `【${currentYear}年${currentMonth + 1}月治疗详情】\n`;
    treatmentRecords.filter(r => {
        if (!r.treatmentDate && !r.created_at) return false;
        const dateStr = r.treatmentDate || r.created_at;
        const date = new Date(dateStr);
        return date.getFullYear() === currentYear && date.getMonth() === currentMonth;
    }).forEach(record => {
        const patient = patients.find(p => p.id === record.patientId);
        textContent += `  ${patient?.name || '-'} | ${record.treatmentDate || '-'} | ${record.treatmentTime || '-'} | ${record.dose || '-'}Gy\n`;
    });
    
    textContent += '\n═══════════════════════════════════════\n';
    textContent += '        放疗流程管理系统\n';
    textContent += '═══════════════════════════════════════\n';
    
    const blob = new Blob([textContent], { type: 'text/plain;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `技师工作统计_${currentYear}年${currentMonth + 1}月.txt`;
    link.click();
    alert('文本文件已导出！');
}

function exportTechnicianToImage() {
    const patients = system.patients;
    const schedules = system.schedules;
    const treatmentRecords = system.treatmentRecords;
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();
    
    const completedPatients = patients.filter(p => {
        const schedule = schedules.find(s => s.patientId === p.id);
        return schedule && schedule.status === '已完成';
    });
    
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    canvas.width = 800;
    canvas.height = 1200;
    
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    ctx.fillStyle = '#4CAF50';
    ctx.fillRect(0, 0, canvas.width, 60);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 28px Microsoft YaHei';
    ctx.fillText('📊 技师工作统计报告', 20, 40);
    
    ctx.font = '14px Microsoft YaHei';
    ctx.fillStyle = '#666666';
    ctx.fillText(`导出时间: ${now.toLocaleString()}`, 20, 85);
    
    ctx.fillStyle = '#e8f5e9';
    ctx.fillRect(20, 110, 370, 100);
    ctx.fillStyle = '#2e7d32';
    ctx.font = 'bold 48px Microsoft YaHei';
    ctx.fillText(`${treatmentRecords.length}`, 180, 165);
    ctx.font = '14px Microsoft YaHei';
    ctx.fillText('总治疗次数', 155, 195);
    
    ctx.fillStyle = '#fff3e0';
    ctx.fillRect(410, 110, 370, 100);
    ctx.fillStyle = '#e65100';
    ctx.font = 'bold 48px Microsoft YaHei';
    ctx.fillText(`${completedPatients.length}`, 570, 165);
    ctx.font = '14px Microsoft YaHei';
    ctx.fillText('疗程完成患者', 540, 195);
    
    ctx.fillStyle = '#333333';
    ctx.font = 'bold 18px Microsoft YaHei';
    ctx.fillText('📈 近7日治疗统计', 20, 250);
    
    const dailyStats = {};
    treatmentRecords.forEach(r => {
        const dateStr = r.treatmentDate || (r.created_at ? r.created_at.split('T')[0] : null);
        if (dateStr) dailyStats[dateStr] = (dailyStats[dateStr] || 0) + 1;
    });
    const recentDays = Object.entries(dailyStats).sort((a, b) => b[0].localeCompare(a[0])).slice(0, 7);
    const maxDailyCount = Math.max(...recentDays.map(d => d[1]), 1);
    
    let yPos = 280;
    recentDays.forEach(([date, count]) => {
        ctx.fillStyle = '#666666';
        ctx.font = '14px Microsoft YaHei';
        ctx.fillText(date, 30, yPos);
        
        ctx.fillStyle = '#e0e0e0';
        ctx.fillRect(150, yPos - 15, 300, 20);
        ctx.fillStyle = '#4CAF50';
        ctx.fillRect(150, yPos - 15, (count / maxDailyCount) * 300, 20);
        
        ctx.fillStyle = '#333333';
        ctx.fillText(`${count}次`, 460, yPos);
        yPos += 30;
    });
    
    ctx.fillStyle = '#333333';
    ctx.font = 'bold 18px Microsoft YaHei';
    ctx.fillText(`📋 ${currentYear}年${currentMonth + 1}月治疗详情`, 20, yPos + 20);
    yPos += 50;
    
    ctx.fillStyle = '#f5f5f5';
    ctx.fillRect(20, yPos - 5, 760, 30);
    ctx.fillStyle = '#333333';
    ctx.font = 'bold 14px Microsoft YaHei';
    ctx.fillText('患者姓名', 30, yPos + 15);
    ctx.fillText('治疗日期', 200, yPos + 15);
    ctx.fillText('治疗时间', 400, yPos + 15);
    ctx.fillText('剂量', 550, yPos + 15);
    
    yPos += 35;
    ctx.font = '14px Microsoft YaHei';
    const monthRecords = treatmentRecords.filter(r => {
        if (!r.treatmentDate && !r.created_at) return false;
        const dateStr = r.treatmentDate || r.created_at;
        const date = new Date(dateStr);
        return date.getFullYear() === currentYear && date.getMonth() === currentMonth;
    }).slice(0, 8);
    
    monthRecords.forEach(record => {
        const patient = patients.find(p => p.id === record.patientId);
        ctx.fillStyle = '#333333';
        ctx.fillText(patient?.name || '-', 30, yPos);
        ctx.fillText(record.treatmentDate || '-', 200, yPos);
        ctx.fillText(record.treatmentTime || '-', 400, yPos);
        ctx.fillText(`${record.dose || '-'} Gy`, 550, yPos);
        yPos += 28;
    });
    
    ctx.fillStyle = '#f5f5f5';
    ctx.fillRect(0, canvas.height - 40, canvas.width, 40);
    ctx.fillStyle = '#666666';
    ctx.font = '12px Microsoft YaHei';
    ctx.fillText('放疗流程管理系统', 20, canvas.height - 15);
    
    const link = document.createElement('a');
    link.download = `技师工作统计_${currentYear}年${currentMonth + 1}月.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
    alert('图片已保存到相册！');
}

async function showPlanApproval() {
    const currentUserId = system.currentUser ? system.currentUser.id : null;
    const currentUserRole = system.currentUser ? system.currentUser.role : null;
    
    const pendingPlans = system.plans.filter(p => {
        if (p.status !== '待审批') return false;
        const patient = system.patients.find(pt => pt.id === p.patientId);
        if (!patient) return false;
        
        // 医生只能看到自己患者的计划，物理师可以看到所有待审批的计划
        if (currentUserRole === 'doctor') {
            return patient.doctorId === currentUserId;
        }
        return true; // 物理师可以看到所有待审批的计划
    });
    
    if (pendingPlans.length === 0) {
        const content = `
            <h2>审批放疗计划</h2>
            <div class="alert alert-info">暂无待审批的计划</div>
        `;
        system.showModal(content);
        return;
    }

    let planList = pendingPlans.map(plan => {
        const patient = system.patients.find(p => p.id === plan.patientId);
        
        let targetArea = patient.targetArea;
        if (typeof targetArea === 'string') {
            try { targetArea = JSON.parse(targetArea); } catch(e) { targetArea = null; }
        }
        
        let dose = plan.dose || plan.prescribedDose || 0;
        let fractionCount = plan.fractionCount || 0;
        
        if (dose === 0 && targetArea) {
            dose = targetArea.prescribedDose || 0;
            fractionCount = targetArea.fractionCount || fractionCount;
        }
        
        return `
            <div class="info-card">
                <h3>${patient.name} - 计划 ${plan.id}</h3>
                <div class="info-row">
                    <span class="info-label">诊断:</span>
                    <span class="info-value">${patient.diagnosis || '未设置'}</span>
                </div>
                <div class="info-row">
                    <span class="info-label">靶区:</span>
                    <span class="info-value">${targetArea?.name || '未设置'}</span>
                </div>
                <div class="info-row">
                    <span class="info-label">处方剂量:</span>
                    <span class="info-value">${dose} Gy</span>
                </div>
                <div class="info-row">
                    <span class="info-label">分割次数:</span>
                    <span class="info-value">${fractionCount} 次</span>
                </div>
                <div class="info-row">
                    <span class="info-label">物理师:</span>
                    <span class="info-value">${plan.physicist || '未分配'}</span>
                </div>
                <button class="action-btn" onclick="approvePlan('${plan.id}', true)">批准</button>
                <button class="action-btn" onclick="approvePlan('${plan.id}', false)">拒绝</button>
            </div>
        `;
    }).join('');

    const content = `
        <h2>审批放疗计划</h2>
        <div>${planList}</div>
    `;
    system.showModal(content);
}

async function approvePlan(planId, approved) {
    const plan = system.plans.find(p => p.id === planId);
    const patient = system.patients.find(p => p.id === plan.patientId);
    const approverName = system.currentUser ? system.currentUser.username : '未知';
    const approverRole = system.currentUser ? system.currentUser.role : '未知';
    
    plan.status = approved ? '已批准' : '已拒绝';
    plan.approvalDate = new Date().toISOString().split('T')[0];
    plan.approver = approverName;
    plan.approverRole = approverRole;
    
    if (approved) {
        patient.status = '待确认';
    } else {
        patient.status = '靶区绘制中';
    }
    
    system.quickSave(['patients', 'plans']);
    
    try {
        const db = window.db;
        if (db && db.plans) {
            await db.plans.update(planId, {
                status: plan.status,
                approvalDate: plan.approvalDate,
                approver: plan.approver,
                approverRole: plan.approverRole
            });
        }
    } catch (err) {
        console.error('更新计划审批信息到云端失败:', err);
    }
    
    system.closeModal();
    showPlanApproval();
}

async function showPlanCreation() {
    const patientsWithTarget = system.patients.filter(p => 
        p.status === '待计划' && p.targetArea
    );
    
    if (patientsWithTarget.length === 0) {
        const content = `
            <h2>制作放疗计划</h2>
            <div class="alert alert-info">暂无需要制作计划的患者</div>
        `;
        system.showModal(content);
        return;
    }

    let patientList = patientsWithTarget.map(p => `
        <div class="info-card">
            <h3>${p.name} (${p.id})</h3>
            <div class="info-row">
                <span class="info-label">诊断:</span>
                <span class="info-value">${p.diagnosis}</span>
            </div>
            <div class="info-row">
                <span class="info-label">靶区:</span>
                <span class="info-value">${p.targetArea.name}</span>
            </div>
            <div class="info-row">
                <span class="info-label">处方剂量:</span>
                <span class="info-value">${p.targetArea.prescribedDose} Gy</span>
            </div>
            <button class="action-btn" onclick="createPlan('${p.id}')">制作计划</button>
        </div>
    `).join('');

    const content = `
        <h2>制作放疗计划</h2>
        <div>${patientList}</div>
    `;
    system.showModal(content);
}

function createPlan(patientId) {
    const patient = system.patients.find(p => p.id === patientId);
    
    // 检查是否已存在该患者的计划
    const existingPlan = system.plans.find(pl => pl.patientId === patientId);
    if (existingPlan) {
        const content = `
            <h2>制作放疗计划 - ${patient.name}</h2>
            <div class="alert alert-warning">
                <p><strong>⚠️ 该患者已存在计划！</strong></p>
                <p>计划名称: ${existingPlan.name}</p>
                <p>计划状态: ${existingPlan.status}</p>
                <p>创建日期: ${existingPlan.creationDate}</p>
                <p>创建者: ${existingPlan.physicist || '未知'}</p>
            </div>
            <p style="color: #666;">如需创建新计划，请先删除或修改现有计划。</p>
        `;
        system.showModal(content);
        return;
    }
    
    const content = `
        <h2>制作放疗计划 - ${patient.name}</h2>
        <form id="planCreationForm">
            <div class="form-group">
                <label>患者放疗部位</label>
                <input type="text" id="patientBodyPart" value="${patient.bodyPart || ''}" readonly style="background-color: #f5f5f5;">
            </div>
            <div class="form-group">
                <label>医嘱信息</label>
                <textarea id="patientMedicalAdvice" rows="4" readonly style="background-color: #f5f5f5;">${patient.medicalAdvice || ''}</textarea>
            </div>
            <div class="form-group">
                <label>靶区名称</label>
                <input type="text" id="targetAreaName" value="${patient.targetArea.name}" readonly style="background-color: #f5f5f5;">
            </div>
            <div class="form-group">
                <label>靶区描述</label>
                <textarea id="targetAreaDesc" readonly style="background-color: #f5f5f5;">${patient.targetArea.description || ''}</textarea>
            </div>
            <div class="form-group">
                <label>计划名称</label>
                <input type="text" id="planName" required value="P1_IMRT">
            </div>
            <div class="form-group">
                <label>总剂量 (Gy)</label>
                <input type="number" id="planDose" required min="0" step="0.1" value="${patient.targetArea.prescribedDose}">
            </div>
            <div class="form-group">
                <label>分割次数</label>
                <input type="number" id="planFractionCount" required min="1" value="${patient.targetArea.fractionCount}">
            </div>
            <div class="form-group">
                <label>单次剂量 (Gy)</label>
                <input type="number" id="planFractionDose" required min="0" step="0.1" readonly>
            </div>
            <div class="form-group">
                <label>计划描述</label>
                <textarea id="planDescription"></textarea>
            </div>
            <button type="submit" class="btn-submit">提交计划</button>
        </form>
    `;
    system.showModal(content);

    const doseInput = document.getElementById('planDose');
    const fractionCountInput = document.getElementById('planFractionCount');
    const fractionDoseInput = document.getElementById('planFractionDose');

    const updateFractionDose = () => {
        const dose = parseFloat(doseInput.value) || 0;
        const count = parseInt(fractionCountInput.value) || 1;
        fractionDoseInput.value = (dose / count).toFixed(2);
    };

    doseInput.addEventListener('input', updateFractionDose);
    fractionCountInput.addEventListener('input', updateFractionDose);
    updateFractionDose();

    document.getElementById('planCreationForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const plan = {
            id: system.generateId('PL'),
            patientId: patientId,
            name: document.getElementById('planName').value,
            dose: parseFloat(document.getElementById('planDose').value),
            fractionCount: parseInt(document.getElementById('planFractionCount').value),
            fractionDose: parseFloat(document.getElementById('planFractionDose').value),
            description: document.getElementById('planDescription').value,
            physicist: system.currentUser ? system.currentUser.username : '物理师',
            physicistId: system.currentUser ? system.currentUser.id : null,
            creationDate: new Date().toISOString().split('T')[0],
            status: '待审批'
        };
        system.plans.push(plan);
        patient.status = '待审批';
        system.quickSave(['patients', 'plans']);
        
        try {
            const db = window.db;
            if (db && db.plans) {
                await db.plans.create({
                    id: plan.id,
                    patientId: plan.patientId,
                    name: plan.name,
                    dose: plan.dose,
                    fractionCount: plan.fractionCount,
                    fractionDose: plan.fractionDose,
                    description: plan.description,
                    physicist: plan.physicist,
                    physicistId: plan.physicistId,
                    creationDate: plan.creationDate,
                    status: plan.status,
                    created_at: new Date().toISOString()
                });
            }
        } catch (err) {
            console.error('保存计划到云端失败:', err);
        }
        
        system.closeModal();
        showPlanCreation();
    });
}

async function showPlanConfirmation() {
    const approvedPlans = system.plans.filter(p => p.status === '已批准');
    
    if (approvedPlans.length === 0) {
        const content = `
            <h2>计划确认</h2>
            <div class="alert alert-info">暂无需要确认的计划</div>
        `;
        system.showModal(content);
        return;
    }

    let planList = approvedPlans.map(plan => {
        const patient = system.patients.find(p => p.id === plan.patientId);
        
        let targetArea = patient.targetArea;
        if (typeof targetArea === 'string') {
            try { targetArea = JSON.parse(targetArea); } catch(e) { targetArea = null; }
        }
        
        let dose = plan.dose || plan.prescribedDose || 0;
        let fractionDose = plan.fractionDose || 0;
        let fractionCount = plan.fractionCount || 0;
        
        if (dose === 0 && targetArea) {
            dose = targetArea.prescribedDose || 0;
            fractionCount = targetArea.fractionCount || fractionCount;
        }
        
        if (fractionDose === 0 && dose > 0 && fractionCount > 0) {
            fractionDose = (dose / fractionCount).toFixed(2);
        }
        
        return `
            <div class="info-card">
                <h3>${patient.name} - 计划 ${plan.id}</h3>
                <div class="info-row">
                    <span class="info-label">总剂量:</span>
                    <span class="info-value">${dose} Gy</span>
                </div>
                <div class="info-row">
                    <span class="info-label">分割次数:</span>
                    <span class="info-value">${fractionCount} 次</span>
                </div>
                <div class="info-row">
                    <span class="info-label">单次剂量:</span>
                    <span class="info-value">${fractionDose} Gy</span>
                </div>
                <button class="action-btn" onclick="confirmPlan('${plan.id}')">确认计划</button>
            </div>
        `;
    }).join('');

    const content = `
        <h2>计划确认</h2>
        <div>${planList}</div>
    `;
    system.showModal(content);
}

async function confirmPlan(planId) {
    const plan = system.plans.find(p => p.id === planId);
    const patient = system.patients.find(p => p.id === plan.patientId);
    
    plan.status = '已确认';
    plan.confirmationDate = new Date().toISOString().split('T')[0];
    patient.status = '待排程';
    
    system.quickSave(['patients', 'plans']);
    system.closeModal();
    showPlanConfirmation();
}

async function showPlanVerification() {
    const patients = system.patients.filter(p => {
        const hasPlan = system.plans.some(pl => pl.patientId === p.id && (pl.status === '已批准' || pl.status === '已确认'));
        return hasPlan;
    });
    
    if (patients.length === 0) {
        const content = `
            <h2>计划验证</h2>
            <div class="alert alert-info">暂无需要验证的患者</div>
        `;
        system.showModal(content);
        return;
    }
    
    let patientList = patients.map(patient => {
        const plan = system.plans.find(pl => pl.patientId === patient.id);
        let targetArea = patient.targetArea;
        if (typeof targetArea === 'string') {
            try { targetArea = JSON.parse(targetArea); } catch(e) { targetArea = null; }
        }
        
        const verificationCount = patient.verificationCount || 0;
        const treatmentMethod = targetArea?.treatmentMethod || '未设置';
        
        return `
            <div class="info-card" style="margin-bottom: 15px;">
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
                    <h3 style="margin: 0;">${patient.name}</h3>
                    <span class="status-badge status-${verificationCount > 0 ? 'completed' : 'pending'}">
                        已验证 ${verificationCount} 次
                    </span>
                </div>
                <div class="info-row">
                    <span class="info-label">患者ID:</span>
                    <span class="info-value">${patient.id}</span>
                </div>
                <div class="info-row">
                    <span class="info-label">治疗方式:</span>
                    <span class="info-value">${treatmentMethod}</span>
                </div>
                <div class="info-row">
                    <span class="info-label">计划状态:</span>
                    <span class="info-value">${plan?.status || '未知'}</span>
                </div>
                <div style="margin-top: 15px; display: flex; gap: 10px;">
                    <button class="btn-submit" style="flex: 1; background: #4CAF50;" onclick="verifyPatientPlan('${patient.id}')">
                        ✓ 确认验证
                    </button>
                    <button class="btn-submit" style="flex: 1; background: #2196F3;" onclick="showVerificationHistory('${patient.id}')">
                        📋 验证记录
                    </button>
                </div>
            </div>
        `;
    }).join('');
    
    const content = `
        <h2>📋 计划验证</h2>
        <p style="color: #666; margin-bottom: 15px;">共 ${patients.length} 位患者需要计划验证</p>
        <div>${patientList}</div>
    `;
    system.showModal(content);
}

async function verifyPatientPlan(patientId) {
    const patient = system.patients.find(p => p.id === patientId);
    if (!patient) {
        console.error('找不到患者:', patientId);
        return;
    }
    
    console.log('验证前:', {
        patientId: patient.id,
        patientName: patient.name,
        currentCount: patient.verificationCount
    });
    
    if (!patient.verificationCount) {
        patient.verificationCount = 0;
    }
    patient.verificationCount++;
    
    if (!patient.verificationHistory) {
        patient.verificationHistory = [];
    }
    patient.verificationHistory.push({
        date: new Date().toISOString().split('T')[0],
        time: new Date().toTimeString().split(' ')[0],
        count: patient.verificationCount
    });
    
    console.log('验证后:', {
        newCount: patient.verificationCount,
        history: patient.verificationHistory
    });
    
    const db = window.db;
    console.log('数据库对象:', db ? '存在' : '不存在');
    
    if (db && db.patients && db.patients.update) {
        try {
            const updateData = {
                verificationcount: patient.verificationCount,
                verificationhistory: JSON.stringify(patient.verificationHistory)
            };
            
            await db.patients.update(patient.id, updateData);
        } catch (err) {
            console.error('保存验证记录到云端失败:', err);
        }
    } else {
        console.warn('数据库未初始化，只保存到本地');
    }
    
    localStorage.setItem('radiotherapy_patients', JSON.stringify(system.patients));
    
    showPlanVerification();
}

function showVerificationHistory(patientId) {
    const patient = system.patients.find(p => p.id === patientId);
    if (!patient) return;
    
    const history = patient.verificationHistory || [];
    
    let historyHTML = history.length > 0 
        ? history.map((h, index) => `
            <div style="padding: 10px; border-bottom: 1px solid #eee; display: flex; justify-content: space-between;">
                <span>第 ${h.count} 次验证</span>
                <span style="color: #666;">${h.date} ${h.time}</span>
            </div>
        `).join('')
        : '<p style="text-align: center; color: #666; padding: 20px;">暂无验证记录</p>';
    
    const content = `
        <h2>📋 ${patient.name} - 验证记录</h2>
        <div class="info-card">
            <div class="info-row">
                <span class="info-label">总验证次数:</span>
                <span class="info-value" style="font-weight: bold; color: #4CAF50;">${patient.verificationCount || 0} 次</span>
            </div>
        </div>
        <div class="info-card">
            <h3>验证历史</h3>
            ${historyHTML}
        </div>
    `;
    system.showModal(content);
}

function showPhysicistStatistics() {
    const patients = system.patients;
    const plans = system.plans;
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();
    const currentPhysicistId = system.currentUser ? system.currentUser.id : null;
    
    // 只统计当前物理师的计划
    const myPlans = plans.filter(p => !currentPhysicistId || p.physicistId === currentPhysicistId);
    const completedPlans = myPlans.filter(p => p.status === '已确认' || p.status === '已批准');
    
    const monthlyPlans = myPlans.filter(p => {
        if (!p.confirmationDate && !p.creationDate) return false;
        const date = new Date(p.confirmationDate || p.creationDate);
        return date.getFullYear() === currentYear && date.getMonth() === currentMonth;
    });
    
    const yearlyPlans = myPlans.filter(p => {
        if (!p.confirmationDate && !p.creationDate) return false;
        const date = new Date(p.confirmationDate || p.creationDate);
        return date.getFullYear() === currentYear;
    });
    
    // 只统计当前物理师的患者
    const myPatientIds = [...new Set(myPlans.map(p => p.patientId))];
    const myPatients = patients.filter(p => myPatientIds.includes(p.id));
    
    const treatmentMethodStats = {};
    myPatients.forEach(p => {
        let targetArea = p.targetArea;
        if (typeof targetArea === 'string') {
            try { targetArea = JSON.parse(targetArea); } catch(e) { targetArea = null; }
        }
        if (targetArea && targetArea.treatmentMethod) {
            const method = targetArea.treatmentMethod;
            treatmentMethodStats[method] = (treatmentMethodStats[method] || 0) + 1;
        }
    });
    
    let totalVerifications = 0;
    myPatients.forEach(p => {
        totalVerifications += (p.verificationCount || 0);
    });
    
    const maxMethodCount = Math.max(...Object.values(treatmentMethodStats), 1);
    let methodHTML = Object.entries(treatmentMethodStats)
        .sort((a, b) => b[1] - a[1])
        .map(([method, count]) => `
            <div style="margin-bottom: 8px;">
                <div style="display: flex; justify-content: space-between; margin-bottom: 2px;">
                    <span style="font-size: 12px;">${method}</span>
                    <span style="font-size: 12px; font-weight: bold;">${count}人</span>
                </div>
                <div style="background: #e0e0e0; border-radius: 4px; height: 16px; overflow: hidden;">
                    <div style="background: linear-gradient(90deg, #9C27B0, #BA68C8); height: 100%; width: ${(count/maxMethodCount)*100}%; border-radius: 4px;"></div>
                </div>
            </div>
        `).join('');
    
    const monthlyPatientList = monthlyPlans.map(plan => {
        const patient = patients.find(p => p.id === plan.patientId);
        if (!patient) return '';
        let targetArea = patient.targetArea;
        if (typeof targetArea === 'string') {
            try { targetArea = JSON.parse(targetArea); } catch(e) { targetArea = null; }
        }
        return `
            <tr style="border-bottom: 1px solid #eee;">
                <td style="padding: 8px;">${patient.name}</td>
                <td style="padding: 8px;">${targetArea?.treatmentMethod || '-'}</td>
                <td style="padding: 8px;">${patient.verificationCount || 0}</td>
                <td style="padding: 8px;">${plan.confirmationDate || plan.creationDate || '-'}</td>
            </tr>
        `;
    }).join('');
    
    const content = `
        <style>
            .stats-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 15px; margin-bottom: 20px; }
            @media (max-width: 600px) { .stats-grid { grid-template-columns: 1fr; } }
            .export-btn { padding: 8px 16px; margin: 5px; border: none; border-radius: 6px; cursor: pointer; font-size: 13px; transition: all 0.2s; }
            .export-btn:hover { transform: translateY(-2px); box-shadow: 0 2px 8px rgba(0,0,0,0.2); }
        </style>
        <h2>📊 物理师工作统计</h2>
        
        <div class="info-card" style="margin-bottom: 20px; background: #f5f5f5;">
            <h3 style="margin-bottom: 10px;">📤 导出统计报告</h3>
            <div style="display: flex; flex-wrap: nowrap; gap: 8px; overflow-x: auto;">
                <button class="export-btn" style="background: #4CAF50; color: white; white-space: nowrap;" onclick="exportPhysicistToExcel()">
                    📊 导出Excel
                </button>
                <button class="export-btn" style="background: #f44336; color: white; white-space: nowrap;" onclick="exportPhysicistToPDF()">
                    📄 导出PDF
                </button>
                <button class="export-btn" style="background: #2196F3; color: white; white-space: nowrap;" onclick="exportPhysicistToText()">
                    📝 导出文本
                </button>
                <button class="export-btn" style="background: #9C27B0; color: white; white-space: nowrap;" onclick="exportPhysicistToImage()">
                    🖼️ 保存到相册
                </button>
            </div>
        </div>
        
        <div class="stats-grid">
            <div class="info-card" style="text-align: center; background: linear-gradient(135deg, #e8f5e9, #c8e6c9);">
                <h3 style="color: #2e7d32; margin-bottom: 10px;">完成计划</h3>
                <p style="font-size: 48px; font-weight: bold; color: #2e7d32; margin: 0;">${completedPlans.length}</p>
                <p style="color: #666; font-size: 12px; margin-top: 5px;">累计完成</p>
            </div>
            <div class="info-card" style="text-align: center; background: linear-gradient(135deg, #fff3e0, #ffe0b2);">
                <h3 style="color: #e65100; margin-bottom: 10px;">计划验证</h3>
                <p style="font-size: 48px; font-weight: bold; color: #e65100; margin: 0;">${totalVerifications}</p>
                <p style="color: #666; font-size: 12px; margin-top: 5px;">总验证次数</p>
            </div>
        </div>
        
        <div class="stats-grid">
            <div class="info-card" style="text-align: center; background: linear-gradient(135deg, #e3f2fd, #bbdefb);">
                <h3 style="color: #1565c0; margin-bottom: 10px;">本月完成</h3>
                <p style="font-size: 36px; font-weight: bold; color: #1565c0; margin: 0;">${monthlyPlans.length}</p>
                <p style="color: #666; font-size: 12px; margin-top: 5px;">${currentYear}年${currentMonth + 1}月</p>
            </div>
            <div class="info-card" style="text-align: center; background: linear-gradient(135deg, #fce4ec, #f8bbd9);">
                <h3 style="color: #c2185b; margin-bottom: 10px;">本年完成</h3>
                <p style="font-size: 36px; font-weight: bold; color: #c2185b; margin: 0;">${yearlyPlans.length}</p>
                <p style="color: #666; font-size: 12px; margin-top: 5px;">${currentYear}年</p>
            </div>
        </div>
        
        <div class="info-card" style="margin-bottom: 20px;">
            <h3>💉 治疗方式统计</h3>
            ${methodHTML || '<p style="color: #666;">暂无数据</p>'}
        </div>
        
        <div class="info-card">
            <h3>📋 ${currentYear}年${currentMonth + 1}月患者详情 (${monthlyPlans.length}人)</h3>
            <div style="overflow-x: auto;">
                <table style="width: 100%; border-collapse: collapse;">
                    <thead>
                        <tr style="background: #f5f5f5;">
                            <th style="padding: 10px; text-align: left;">姓名</th>
                            <th style="padding: 10px; text-align: left;">治疗方式</th>
                            <th style="padding: 10px; text-align: left;">验证次数</th>
                            <th style="padding: 10px; text-align: left;">确认日期</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${monthlyPatientList || '<tr><td colspan="4" style="text-align: center; padding: 20px; color: #666;">本月暂无数据</td></tr>'}
                    </tbody>
                </table>
            </div>
        </div>
    `;
    system.showModal(content);
}

async function showScheduling() {
    const patientsForScheduling = system.patients.filter(p => {
        const hasConfirmedPlan = system.plans.some(pl => pl.patientId === p.id && pl.status === '已确认');
        const hasSchedule = system.schedules.some(s => s.patientId === p.id);
        return (p.status === '待排程' || p.status === '待治疗') && hasConfirmedPlan && !hasSchedule;
    });
    
    const patientsWithSchedule = system.patients.filter(p => {
        const schedule = system.schedules.find(s => s.patientId === p.id);
        return schedule;
    });
    
    const completedSchedulePatients = system.patients.filter(p => {
        const schedule = system.schedules.find(s => s.patientId === p.id);
        return schedule && schedule.status === '已完成';
    });
    
    const patientsWithTreatmentNoSchedule = system.patients.filter(p => {
        const hasSchedule = system.schedules.some(s => s.patientId === p.id);
        const hasTreatmentRecords = system.treatmentRecords.some(tr => tr.patientId === p.id);
        return !hasSchedule && hasTreatmentRecords;
    });
    
    let newScheduleList = '';
    if (patientsForScheduling.length > 0) {
        newScheduleList = patientsForScheduling.map(p => {
            const plan = system.plans.find(pl => pl.patientId === p.id && pl.status === '已确认');
            return `
                <div class="info-card" style="border-left: 4px solid #ff9800;">
                    <h3>${p.name} (${p.id})</h3>
                    <div class="info-row">
                        <span class="info-label">状态:</span>
                        <span class="info-value"><span class="status-badge status-pending">${p.status}</span></span>
                    </div>
                    <div class="info-row">
                        <span class="info-label">计划:</span>
                        <span class="info-value">${plan?.name || '无'}</span>
                    </div>
                    <div class="info-row">
                        <span class="info-label">总次数:</span>
                        <span class="info-value">${plan?.fractionCount || 0} 次</span>
                    </div>
                    <button class="action-btn" style="background: #4CAF50;" onclick="schedulePatient('${p.id}')">📅 新建排程</button>
                </div>
            `;
        }).join('');
    }
    
    let existingScheduleList = '';
    if (patientsWithSchedule.length > 0) {
        existingScheduleList = patientsWithSchedule.map(p => {
            const schedule = system.schedules.find(s => s.patientId === p.id);
            const plan = system.plans.find(pl => pl.patientId === p.id);
            const isCompleted = schedule && schedule.status === '已完成';
            return `
                <div class="info-card" style="border-left: 4px solid ${isCompleted ? '#4CAF50' : '#2196F3'};">
                    <h3>${p.name} (${p.id})</h3>
                    <div class="info-row">
                        <span class="info-label">状态:</span>
                        <span class="info-value"><span class="status-badge ${isCompleted ? 'status-completed' : 'status-inprogress'}">${p.status}</span></span>
                    </div>
                    <div class="info-row">
                        <span class="info-label">开始日期:</span>
                        <span class="info-value">${schedule?.startDate || '-'}</span>
                    </div>
                    <div class="info-row">
                        <span class="info-label">治疗进度:</span>
                        <span class="info-value">${schedule?.completedFractions || 0} / ${schedule?.totalFractions || 0} 次</span>
                    </div>
                    ${!isCompleted ? `
                    <div style="display: flex; gap: 10px; margin-top: 10px;">
                        <button class="action-btn" style="background: #2196F3; flex: 1;" onclick="editSchedule('${p.id}')">✏️ 修改排程</button>
                        <button class="action-btn" style="background: #ff9800; flex: 1;" onclick="viewScheduleDetail('${p.id}')">📋 查看详情</button>
                    </div>
                    ` : `
                    <div style="margin-top: 10px;">
                        <button class="action-btn" style="background: #4CAF50; width: 100%;" onclick="viewScheduleDetail('${p.id}')">📋 查看详情</button>
                    </div>
                    `}
                </div>
            `;
        }).join('');
    }
    
    if (patientsForScheduling.length === 0 && patientsWithSchedule.length === 0 && patientsWithTreatmentNoSchedule.length === 0) {
        const content = `
            <h2>排程管理</h2>
            <div class="alert alert-info">暂无需要排程的患者</div>
        `;
        system.showModal(content);
        return;
    }
    
    let treatmentNoScheduleList = '';
    if (patientsWithTreatmentNoSchedule.length > 0) {
        treatmentNoScheduleList = patientsWithTreatmentNoSchedule.map(p => {
            const treatmentRecords = system.treatmentRecords.filter(tr => tr.patientId === p.id);
            const plan = system.plans.find(pl => pl.patientId === p.id);
            return `
                <div class="info-card" style="border-left: 4px solid #e91e63;">
                    <h3>${p.name} (${p.id})</h3>
                    <div class="info-row">
                        <span class="info-label">状态:</span>
                        <span class="info-value"><span class="status-badge status-inprogress">${p.status}</span></span>
                    </div>
                    <div class="info-row">
                        <span class="info-label">已治疗次数:</span>
                        <span class="info-value" style="color: #e91e63; font-weight: bold;">${treatmentRecords.length} 次</span>
                    </div>
                    ${plan ? `
                    <div class="info-row">
                        <span class="info-label">计划总次数:</span>
                        <span class="info-value">${plan.fractions || plan.fractionCount || '-'} 次</span>
                    </div>
                    ` : ''}
                    <div class="info-row">
                        <span class="info-label">最近治疗:</span>
                        <span class="info-value">${treatmentRecords.length > 0 ? (treatmentRecords[treatmentRecords.length - 1].treatmentDate || '-') : '-'}</span>
                    </div>
                    <button class="action-btn" style="background: #e91e63;" onclick="createScheduleFromTreatment('${p.id}')">📅 补建排程</button>
                </div>
            `;
        }).join('');
    }

    const content = `
        <h2>📅 排程管理</h2>
        
        ${patientsForScheduling.length > 0 ? `
            <div class="info-card" style="background: #fff3e0; margin-bottom: 15px;">
                <h3 style="color: #e65100;">待排程患者 (${patientsForScheduling.length}人)</h3>
            </div>
            <div>${newScheduleList}</div>
        ` : ''}
        
        ${patientsWithTreatmentNoSchedule.length > 0 ? `
            <div class="info-card" style="background: #fce4ec; margin-bottom: 15px; margin-top: ${patientsForScheduling.length > 0 ? '20px' : '0'};">
                <h3 style="color: #c2185b;">有治疗记录但无排程 (${patientsWithTreatmentNoSchedule.length}人)</h3>
            </div>
            <div>${treatmentNoScheduleList}</div>
        ` : ''}
        
        ${patientsWithSchedule.length > 0 ? `
            <div class="info-card" style="background: #e3f2fd; margin-bottom: 15px; margin-top: ${patientsForScheduling.length > 0 || patientsWithTreatmentNoSchedule.length > 0 ? '20px' : '0'};">
                <h3 style="color: #1565c0;">已有排程患者 (${patientsWithSchedule.length}人)</h3>
            </div>
            <div>${existingScheduleList}</div>
        ` : ''}
    `;
    system.showModal(content);
}

function createScheduleFromTreatment(patientId) {
    const patient = system.patients.find(p => p.id === patientId);
    const plan = system.plans.find(pl => pl.patientId === patientId);
    const treatmentRecords = system.treatmentRecords.filter(tr => tr.patientId === patientId);
    
    if (!patient) {
        alert('患者不存在');
        return;
    }
    
    const totalFractions = plan?.fractions || plan?.fractionCount || 25;
    const completedFractions = treatmentRecords.length;
    
    const content = `
        <h2>📅 补建排程 - ${patient.name}</h2>
        <form id="createScheduleForm">
            <div class="form-group">
                <label>总分割次数</label>
                <input type="number" id="scheduleTotalFractions" value="${totalFractions}" required min="${completedFractions}">
            </div>
            <div class="form-group">
                <label>已完成次数</label>
                <input type="number" id="scheduleCompletedFractions" value="${completedFractions}" readonly style="background: #f5f5f5;">
            </div>
            <div class="form-group">
                <label>开始日期</label>
                <input type="date" id="scheduleStartDate" value="${treatmentRecords.length > 0 ? treatmentRecords[0].treatmentDate : new Date().toISOString().split('T')[0]}" required>
            </div>
            <div style="display: flex; gap: 10px;">
                <button type="submit" class="btn-submit" style="flex: 1; background: #e91e63;">确认创建</button>
                <button type="button" class="btn-submit" style="flex: 1; background: #666;" onclick="system.closeModal()">取消</button>
            </div>
        </form>
    `;
    
    system.showModal(content);
    
    document.getElementById('createScheduleForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const total = parseInt(document.getElementById('scheduleTotalFractions').value);
        const completed = parseInt(document.getElementById('scheduleCompletedFractions').value);
        const startDate = document.getElementById('scheduleStartDate').value;
        
        let planId = plan?.id || '';
        
        if (!planId) {
            const newPlan = {
                id: system.generateId('PL'),
                patientId: patientId,
                name: `${patient.name}的治疗计划`,
                status: '已确认',
                fractions: total,
                prescribedDose: total * 2,
                physicist: '物理师',
                created_at: new Date().toISOString()
            };
            system.plans.push(newPlan);
            planId = newPlan.id;
            
            localStorage.setItem('radiotherapy_plans', JSON.stringify(system.plans));
            
            const dbPlans = window.db;
            if (dbPlans && dbPlans.plans) {
                try {
                    await dbPlans.plans.create({
                        id: newPlan.id,
                        patientId: newPlan.patientId,
                        name: newPlan.name,
                        status: newPlan.status,
                        fractions: newPlan.fractions,
                        prescribedDose: newPlan.prescribedDose,
                        physicist: newPlan.physicist,
                        created_at: newPlan.created_at
                    });
                } catch (err) {
                    console.error('创建计划失败:', err);
                }
            }
        }
        
        const schedule = {
            id: system.generateId('S'),
            patientId: patientId,
            planId: planId,
            status: completed >= total ? '已完成' : '待治疗',
            startDate: startDate,
            totalFractions: total,
            completedFractions: completed,
            creationDate: new Date().toISOString().split('T')[0],
            created_at: new Date().toISOString()
        };
        
        system.schedules.push(schedule);
        patient.status = completed >= total ? '治疗完成' : '治疗中';
        
        localStorage.setItem('radiotherapy_schedules', JSON.stringify(system.schedules));
        localStorage.setItem('radiotherapy_patients', JSON.stringify(system.patients));
        
        const db = window.db;
        if (db && db.schedules) {
            try {
                await db.schedules.create({
                    id: schedule.id,
                    patientId: schedule.patientId,
                    planId: schedule.planId,
                    status: schedule.status,
                    startDate: schedule.startDate,
                    totalFractions: schedule.totalFractions,
                    completedFractions: schedule.completedFractions,
                    creationDate: schedule.creationDate,
                    created_at: schedule.created_at
                });
            } catch (err) {
                console.error('保存排程到云端失败:', err);
            }
        }
        
        if (db && db.patients) {
            try {
                await db.patients.update(patient.id, { status: patient.status });
            } catch (err) {
                console.error('更新患者状态失败:', err);
            }
        }
        
        showScheduling();
    });
}

function editSchedule(patientId) {
    const patient = system.patients.find(p => p.id === patientId);
    const schedule = system.schedules.find(s => s.patientId === patientId);
    const plan = system.plans.find(p => p.patientId === patientId);
    
    if (!schedule) {
        alert('未找到排程信息');
        return;
    }
    
    const content = `
        <h2>✏️ 修改排程 - ${patient.name}</h2>
        <form id="editScheduleForm">
            <div class="form-group">
                <label>分割次数</label>
                <input type="number" id="editTotalFractions" value="${schedule.totalFractions}" required min="${schedule.completedFractions || 1}">
                <p style="color: #666; font-size: 12px;">已完成 ${schedule.completedFractions || 0} 次，不能少于已完成次数</p>
            </div>
            <div class="form-group">
                <label>开始日期</label>
                <input type="date" id="editStartDate" value="${schedule.startDate}" required>
            </div>
            <div class="form-group">
                <label>是否包含周六周日</label>
                <div style="display: flex; align-items: center;">
                    <input type="checkbox" id="editIncludeWeekend" ${schedule.includeWeekend ? 'checked' : ''} style="width: 24px; height: 24px; margin-right: 2px; cursor: pointer;">
                    <span style="margin-left: 0;">勾选后包含周六和周日</span>
                </div>
            </div>
            <div class="form-group">
                <label>治疗周期预览</label>
                <div id="editTreatmentSchedule" style="max-height: 200px; overflow-y: auto; border: 1px solid #ddd; padding: 10px; border-radius: 5px;">
                    <p style="color: #666;">修改日期或次数后自动更新</p>
                </div>
            </div>
            <div class="form-group">
                <label>备注</label>
                <textarea id="editScheduleNote">${schedule.note || ''}</textarea>
            </div>
            <div style="display: flex; gap: 10px;">
                <button type="submit" class="btn-submit" style="flex: 1; background: #4CAF50;">💾 保存修改</button>
                <button type="button" class="btn-submit" style="flex: 1; background: #666;" onclick="showScheduling()">取消</button>
            </div>
        </form>
    `;
    system.showModal(content);
    
    const generateEditSchedule = () => {
        const startDate = document.getElementById('editStartDate').value;
        const includeWeekend = document.getElementById('editIncludeWeekend').checked;
        const totalFractions = parseInt(document.getElementById('editTotalFractions').value) || 0;
        const scheduleDiv = document.getElementById('editTreatmentSchedule');
        
        if (!startDate || totalFractions === 0) {
            scheduleDiv.innerHTML = '<p style="color: #666;">请选择开始日期</p>';
            return;
        }
        
        let scheduleHTML = '';
        let currentDate = new Date(startDate);
        let scheduledCount = 0;
        
        while (scheduledCount < totalFractions) {
            const weekDay = currentDate.getDay();
            const isWeekend = weekDay === 0 || weekDay === 6;
            
            if (!includeWeekend && isWeekend) {
                currentDate.setDate(currentDate.getDate() + 1);
                continue;
            }
            
            scheduledCount++;
            const dateStr = currentDate.toISOString().split('T')[0];
            const weekDayNames = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
            const isCompleted = scheduledCount <= (schedule.completedFractions || 0);
            
            scheduleHTML += `
                <div style="padding: 8px; border-bottom: 1px solid #eee; display: flex; justify-content: space-between; align-items: center; ${isCompleted ? 'background: #e8f5e9;' : ''}">
                    <span style="font-weight: 500;">第${scheduledCount}次 ${isCompleted ? '✓' : ''}</span>
                    <span>${dateStr}</span>
                    <span style="color: #666; font-size: 0.9em;">${weekDayNames[weekDay]}</span>
                </div>
            `;
            
            currentDate.setDate(currentDate.getDate() + 1);
        }
        
        scheduleDiv.innerHTML = scheduleHTML;
    };
    
    document.getElementById('editStartDate').addEventListener('change', generateEditSchedule);
    document.getElementById('editIncludeWeekend').addEventListener('change', generateEditSchedule);
    document.getElementById('editTotalFractions').addEventListener('input', generateEditSchedule);
    
    generateEditSchedule();
    
    document.getElementById('editScheduleForm').addEventListener('submit', (e) => {
        e.preventDefault();
        
        const newTotalFractions = parseInt(document.getElementById('editTotalFractions').value);
        const completedFractions = schedule.completedFractions || 0;
        
        if (newTotalFractions < completedFractions) {
            alert(`总次数不能少于已完成次数 (${completedFractions} 次)`);
            return;
        }
        
        schedule.totalFractions = newTotalFractions;
        schedule.startDate = document.getElementById('editStartDate').value;
        schedule.includeWeekend = document.getElementById('editIncludeWeekend').checked;
        schedule.note = document.getElementById('editScheduleNote').value;
        
        system.quickSave(['schedules']);
        
        showScheduling();
    });
}

function viewScheduleDetail(patientId) {
    const patient = system.patients.find(p => p.id === patientId);
    const schedule = system.schedules.find(s => s.patientId === patientId);
    
    if (!schedule) {
        alert('未找到排程信息');
        return;
    }
    
    const treatmentRecords = system.treatmentRecords.filter(tr => tr.patientId === patientId);
    
    let scheduleHTML = '';
    let currentDate = new Date(schedule.startDate);
    let scheduledCount = 0;
    const includeWeekend = schedule.includeWeekend;
    
    while (scheduledCount < schedule.totalFractions) {
        const weekDay = currentDate.getDay();
        const isWeekend = weekDay === 0 || weekDay === 6;
        
        if (!includeWeekend && isWeekend) {
            currentDate.setDate(currentDate.getDate() + 1);
            continue;
        }
        
        scheduledCount++;
        const dateStr = currentDate.toISOString().split('T')[0];
        const weekDayNames = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
        const isCompleted = scheduledCount <= (schedule.completedFractions || 0);
        const record = treatmentRecords.find(tr => tr.fractionNumber === scheduledCount);
        
        scheduleHTML += `
            <div style="padding: 10px; border-bottom: 1px solid #eee; ${isCompleted ? 'background: #e8f5e9;' : ''}">
                <div style="display: flex; justify-content: space-between; align-items: center;">
                    <span style="font-weight: bold;">第${scheduledCount}次 ${isCompleted ? '✅' : '⏳'}</span>
                    <span>${dateStr} ${weekDayNames[weekDay]}</span>
                </div>
                ${record ? `
                    <div style="margin-top: 5px; color: #666; font-size: 12px;">
                        实际治疗: ${record.treatmentDate || '-'} ${record.treatmentTime || ''} | 剂量: ${record.dose || '-'}Gy
                    </div>
                ` : ''}
            </div>
        `;
        
        currentDate.setDate(currentDate.getDate() + 1);
    }
    
    const content = `
        <h2>📋 排程详情 - ${patient.name}</h2>
        <div class="info-card">
            <div class="info-row">
                <span class="info-label">开始日期:</span>
                <span class="info-value">${schedule.startDate}</span>
            </div>
            <div class="info-row">
                <span class="info-label">总次数:</span>
                <span class="info-value">${schedule.totalFractions} 次</span>
            </div>
            <div class="info-row">
                <span class="info-label">已完成:</span>
                <span class="info-value" style="color: #4CAF50; font-weight: bold;">${schedule.completedFractions || 0} 次</span>
            </div>
            <div class="info-row">
                <span class="info-label">包含周末:</span>
                <span class="info-value">${schedule.includeWeekend ? '是' : '否'}</span>
            </div>
            ${schedule.note ? `
                <div class="info-row">
                    <span class="info-label">备注:</span>
                    <span class="info-value">${schedule.note}</span>
                </div>
            ` : ''}
        </div>
        <div class="info-card">
            <h3>治疗日程</h3>
            <div style="max-height: 400px; overflow-y: auto;">
                ${scheduleHTML}
            </div>
        </div>
    `;
    system.showModal(content);
}

function schedulePatient(patientId) {
    const patient = system.patients.find(p => p.id === patientId);
    const plan = system.plans.find(p => p.patientId === patientId && p.status === '已确认');
    
    if (!plan) {
        const unconfirmedPlan = system.plans.find(p => p.patientId === patientId);
        let content = `
            <h2>排程 - ${patient.name}</h2>
            <div class="alert alert-warning" style="background: #fff3e0; border-color: #ff9800;">
                <strong>⚠️ 无法排程</strong>
                <p style="margin-top: 10px;">该患者没有已确认的治疗计划，无法创建排程。</p>
        `;
        
        if (unconfirmedPlan) {
            content += `
                <p style="margin-top: 10px;">当前计划状态: <span class="status-badge status-pending">${unconfirmedPlan.status}</span></p>
                <p style="color: #666;">请先确认计划后再进行排程。</p>
            `;
        } else {
            content += `
                <p style="margin-top: 10px;">该患者尚未创建治疗计划。</p>
                <p style="color: #666;">请先创建计划并确认后再进行排程。</p>
            `;
        }
        
        content += `</div>`;
        system.showModal(content);
        return;
    }
    
    const content = `
        <h2>排程 - ${patient.name}</h2>
        <form id="schedulingForm">
            <div class="form-group">
                <label>分割次数</label>
                <input type="number" id="totalFractions" value="${plan.fractionCount}" required min="1">
            </div>
            <div class="form-group">
                <label>开始日期</label>
                <input type="date" id="startDate" required>
            </div>
            <div class="form-group">
                <label>是否包含周六周日</label>
                <div style="display: flex; align-items: center;">
                    <input type="checkbox" id="includeWeekend" onchange="generateTreatmentSchedule()" style="width: 24px; height: 24px; margin-right: 2px; cursor: pointer;">
                    <span style="margin-left: 0;">勾选后包含周六和周日</span>
                </div>
            </div>
            <div class="form-group">
                <label>治疗周期</label>
                <div id="treatmentSchedule" style="max-height: 300px; overflow-y: auto; border: 1px solid #ddd; padding: 10px; border-radius: 5px;">
                    <p style="color: #666;">请选择开始日期</p>
                </div>
            </div>
            <div class="form-group">
                <label>备注</label>
                <textarea id="scheduleNote"></textarea>
            </div>
            <button type="submit" class="btn-submit">创建排程</button>
        </form>
    `;
    system.showModal(content);

    window.generateTreatmentSchedule = function() {
        const startDate = document.getElementById('startDate').value;
        const includeWeekend = document.getElementById('includeWeekend').checked;
        const totalFractions = parseInt(document.getElementById('totalFractions').value) || 0;
        const scheduleDiv = document.getElementById('treatmentSchedule');
        
        if (!startDate || totalFractions === 0) {
            scheduleDiv.innerHTML = '<p style="color: #666;">请选择开始日期</p>';
            return;
        }
        
        let scheduleHTML = '';
        let currentDate = new Date(startDate);
        let scheduledCount = 0;
        
        while (scheduledCount < totalFractions) {
            const weekDay = currentDate.getDay();
            const isWeekend = weekDay === 0 || weekDay === 6;
            
            if (!includeWeekend && isWeekend) {
                currentDate.setDate(currentDate.getDate() + 1);
                continue;
            }
            
            scheduledCount++;
            const dateStr = currentDate.toISOString().split('T')[0];
            const weekDayNames = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
            
            scheduleHTML += `
                <div style="padding: 8px; border-bottom: 1px solid #eee; display: flex; justify-content: space-between; align-items: center;">
                    <span style="font-weight: 500;">第${scheduledCount}次</span>
                    <span>${dateStr}</span>
                    <span style="color: #666; font-size: 0.9em;">${weekDayNames[weekDay]}</span>
                </div>
            `;
            
            currentDate.setDate(currentDate.getDate() + 1);
        }
        
        scheduleDiv.innerHTML = scheduleHTML;
    };

    document.getElementById('startDate').addEventListener('change', generateTreatmentSchedule);
    document.getElementById('includeWeekend').addEventListener('change', generateTreatmentSchedule);
    document.getElementById('schedulingForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const schedule = {
            id: system.generateId('S'),
            patientId: patientId,
            planId: plan.id,
            startDate: document.getElementById('startDate').value,
            includeWeekend: document.getElementById('includeWeekend').checked,
            note: document.getElementById('scheduleNote').value,
            totalFractions: plan.fractionCount,
            completedFractions: 0,
            status: '待治疗',
            creationDate: new Date().toISOString().split('T')[0],
            created_at: new Date().toISOString()
        };
        system.schedules.push(schedule);
        patient.status = '待治疗';
        system.quickSave(['patients', 'schedules']);
        
        const db = window.db;
        if (db && db.schedules) {
            try {
                await db.schedules.create({
                    id: schedule.id,
                    patientId: schedule.patientId,
                    planId: schedule.planId,
                    startDate: schedule.startDate,
                    totalFractions: schedule.totalFractions,
                    completedFractions: schedule.completedFractions,
                    status: schedule.status,
                    creationDate: schedule.creationDate,
                    created_at: schedule.created_at
                });
            } catch (err) {
                console.error('保存排程到云端失败:', err);
            }
        }
        
        if (db && db.patients) {
            try {
                await db.patients.update(patient.id, { status: patient.status });
            } catch (err) {
                console.error('更新患者状态到云端失败:', err);
            }
        }
        
        system.closeModal();
        showScheduling();
    });
}

async function showPlanExecution() {
    const scheduledPatients = system.schedules.filter(s => s.status !== '已完成');
    
    if (scheduledPatients.length === 0) {
        const content = `
            <h2>调用放疗计划</h2>
            <div class="alert alert-info">暂无待执行的计划</div>
        `;
        system.showModal(content);
        return;
    }

    let scheduleList = scheduledPatients.map(s => {
        const patient = system.patients.find(p => p.id === s.patientId);
        const plan = system.plans.find(p => p.id === s.planId);
        
        let targetArea = patient.targetArea;
        if (typeof targetArea === 'string') {
            try { targetArea = JSON.parse(targetArea); } catch(e) { targetArea = null; }
        }
        
        let dose = plan.dose || plan.prescribedDose || 0;
        let fractionDose = plan.fractionDose || 0;
        let fractionCount = plan.fractionCount || 0;
        
        if (dose === 0 && targetArea) {
            dose = targetArea.prescribedDose || 0;
            fractionCount = targetArea.fractionCount || fractionCount;
        }
        
        if (fractionDose === 0 && dose > 0 && fractionCount > 0) {
            fractionDose = (dose / fractionCount).toFixed(2);
        }
        
        return `
            <div class="info-card" style="display: flex; align-items: center; padding: 15px;">
                <div style="flex: 1;">
                    <h3 style="margin: 0 0 10px 0;">${patient.name} - 计划 ${plan.id}</h3>
                    <div class="info-row">
                        <span class="info-label">已完成:</span>
                        <span class="info-value">${s.completedFractions}/${s.totalFractions} 次</span>
                    </div>
                    <div class="info-row">
                        <span class="info-label">总剂量:</span>
                        <span class="info-value">${dose} Gy</span>
                    </div>
                    <div class="info-row">
                        <span class="info-label">单次剂量:</span>
                        <span class="info-value">${fractionDose} Gy</span>
                    </div>
                </div>
                <div onclick="event.stopPropagation(); sendPatientNotification('${patient.id}', '${patient.name}')" 
                     class="icon-btn" 
                     style="margin-left: 10px; cursor: pointer; padding: 10px; background: #2196F3; border-radius: 50%; display: flex; align-items: center; justify-content: center; width: 44px; height: 44px; transition: transform 0.1s;"
                     onmousedown="this.style.transform='scale(0.9)'" 
                     onmouseup="this.style.transform='scale(1)'" 
                     onmouseleave="this.style.transform='scale(1)'"
                     title="点击发送通知给患者">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="white">
                        <path d="M20 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h14l4 4V6c0-1.1-.9-2-2-2zm0 14H4V6h16v12z"/>
                    </svg>
                </div>
                <div onclick="event.stopPropagation(); playVoiceNotification('${patient.name}，患者请准备')" 
                     style="margin-left: 10px; cursor: pointer; padding: 10px; background: #FF9800; border-radius: 50%; display: flex; align-items: center; justify-content: center; width: 44px; height: 44px; transition: transform 0.1s;"
                     onmousedown="this.style.transform='scale(0.9)'" 
                     onmouseup="this.style.transform='scale(1)'" 
                     onmouseleave="this.style.transform='scale(1)'"
                     title="点击播放语音">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="white">
                        <path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z"/>
                    </svg>
                </div>
                <div onclick="event.stopPropagation(); showConfirmTreatment('${s.id}')" 
                     style="margin-left: 10px; cursor: pointer; padding: 10px; background: #4CAF50; border-radius: 8px; display: flex; align-items: center; justify-content: center; width: 60px; height: 44px;"
                     title="点击确认治疗">
                    <span style="color: white; font-weight: bold;">治疗</span>
                </div>
            </div>
        `;
    }).join('');

    const content = `
        <h2>调用放疗计划</h2>
        <div>${scheduleList}</div>
    `;
    system.showModal(content);
}

async function sendPatientNotification(patientId, patientName) {
    const patient = system.patients.find(p => p.id === patientId);
    if (!patient) return;
    
    const communication = {
        id: system.generateId('C'),
        patientId: patientId,
        type: '治疗通知',
        content: '患者请准备',
        status: '未读',
        sender: '技师',
        creationDate: new Date().toISOString().split('T')[0],
        created_at: new Date().toISOString()
    };
    system.communicationRecords.push(communication);
    
    // 只保存通知数据到 Supabase
    try {
        const db = window.db;
        if (db && db.communications) {
            await db.communications.create({
                id: communication.id,
                patientId: communication.patientId,
                content: communication.content,
                type: communication.type,
                status: communication.status,
                sender: communication.sender,
                created_at: communication.created_at
            });
            console.log('通知已保存到云端');
        }
    } catch (error) {
        console.error('保存通知失败:', error);
    }
}

async function showConfirmTreatment(scheduleId) {
    const schedule = system.schedules.find(s => s.id === scheduleId);
    const patient = system.patients.find(p => p.id === schedule.patientId);
    const plan = system.plans.find(p => p.id === schedule.planId);
    
    let targetArea = patient.targetArea;
    if (typeof targetArea === 'string') {
        try { targetArea = JSON.parse(targetArea); } catch(e) { targetArea = null; }
    }
    
    let dose = plan.dose || plan.prescribedDose || 0;
    let fractionDose = plan.fractionDose || 0;
    let fractionCount = plan.fractionCount || 0;
    
    if (dose === 0 && targetArea) {
        dose = targetArea.prescribedDose || 0;
        fractionCount = targetArea.fractionCount || fractionCount;
    }
    
    if (fractionDose === 0 && dose > 0 && fractionCount > 0) {
        fractionDose = (dose / fractionCount).toFixed(2);
    }
    
    const content = `
        <h2>确认治疗 - ${patient.name}</h2>
        <div class="info-card">
            <h3>治疗信息</h3>
            <div class="info-row">
                <span class="info-label">患者姓名:</span>
                <span class="info-value">${patient.name}</span>
            </div>
            <div class="info-row">
                <span class="info-label">计划ID:</span>
                <span class="info-value">${plan.id}</span>
            </div>
            <div class="info-row">
                <span class="info-label">总剂量:</span>
                <span class="info-value">${dose} Gy</span>
            </div>
            <div class="info-row">
                <span class="info-label">单次剂量:</span>
                <span class="info-value">${fractionDose} Gy</span>
            </div>
            <div class="info-row">
                <span class="info-label">当前进度:</span>
                <span class="info-value">${schedule.completedFractions}/${schedule.totalFractions} 次</span>
            </div>
            <div class="info-row">
                <span class="info-label">本次治疗:</span>
                <span class="info-value" style="color: #4CAF50; font-weight: bold;">第 ${schedule.completedFractions + 1} 次</span>
            </div>
            <div style="margin-top: 20px; padding-top: 15px; border-top: 1px solid #eee; text-align: center;">
                <button onclick="confirmTreatment('${scheduleId}')" class="btn-submit" style="background: #4CAF50; padding: 12px 30px; font-size: 16px;">
                    ✓ 确认治疗
                </button>
                <button onclick="system.closeModal()" class="btn-submit" style="background: #666; margin-left: 10px; padding: 12px 20px;">
                    取消
                </button>
            </div>
        </div>
    `;
    system.showModal(content);
}

async function confirmTreatment(scheduleId) {
    const schedule = system.schedules.find(s => s.id === scheduleId);
    const patient = system.patients.find(p => p.id === schedule.patientId);
    const plan = system.plans.find(p => p.id === schedule.planId);
    
    let targetArea = patient.targetArea;
    if (typeof targetArea === 'string') {
        try { targetArea = JSON.parse(targetArea); } catch(e) { targetArea = null; }
    }
    
    let dose = plan.dose || plan.prescribedDose || 0;
    let fractionDose = plan.fractionDose || 0;
    let fractionCount = plan.fractionCount || 0;
    
    if (dose === 0 && targetArea) {
        dose = targetArea.prescribedDose || 0;
        fractionCount = targetArea.fractionCount || fractionCount;
    }
    
    if (fractionDose === 0 && dose > 0 && fractionCount > 0) {
        fractionDose = (dose / fractionCount).toFixed(2);
    }
    
    schedule.completedFractions++;
    
    if (schedule.completedFractions >= schedule.totalFractions) {
        schedule.status = '已完成';
        patient.status = '治疗完成';
    }
    
    const record = {
        id: system.generateId('TR'),
        patientId: schedule.patientId,
        planId: schedule.planId,
        scheduleId: scheduleId,
        fractionNumber: schedule.completedFractions,
        treatmentDate: new Date().toISOString().split('T')[0],
        treatmentTime: new Date().toTimeString().split(' ')[0],
        dose: parseFloat(fractionDose),
        note: '',
        technician: '技师',
        created_at: new Date().toISOString()
    };
    system.treatmentRecords.push(record);
    
    localStorage.setItem('radiotherapy_treatmentRecords', JSON.stringify(system.treatmentRecords));
    localStorage.setItem('radiotherapy_schedules', JSON.stringify(system.schedules));
    localStorage.setItem('radiotherapy_patients', JSON.stringify(system.patients));
    
    const db = window.db;
    if (db && db.treatments) {
        try {
            const treatmentData = {
                id: record.id,
                patientid: record.patientId,
                planid: record.planId,
                scheduleid: record.scheduleId,
                fractionnumber: record.fractionNumber,
                treatmentdate: record.treatmentDate,
                treatmenttime: record.treatmentTime,
                dose: record.dose,
                note: record.note,
                technician: record.technician,
                created_at: record.created_at
            };
            await db.treatments.create(treatmentData);
        } catch (err) {
            console.error('保存治疗记录到云端失败:', err);
        }
    }
    
    system.closeModal();
    showPlanExecution();
}

async function notifyPatient(scheduleId) {
    const schedule = system.schedules.find(s => s.id === scheduleId);
    const patient = system.patients.find(p => p.id === schedule.patientId);
    
    const communication = {
        id: system.generateId('C'),
        patientId: patient.id,
        patientName: patient.name,
        patientPhone: patient.phone,
        content: '治疗请准备',
        type: '治疗通知',
        sender: '技师',
        creationDate: new Date().toISOString().split('T')[0]
    };
    system.communicationRecords.push(communication);
    system.quickSave(['communicationRecords']);
    
    alert(`已发送治疗通知给患者 ${patient.name}\n手机号：${patient.phone}\n\n${communication.content}`);
    
    playVoiceNotification(`${patient.name}，治疗请准备`);
}

function playVoiceNotification(text) {
    if ('speechSynthesis' in window) {
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = 'zh-CN';
        utterance.rate = 1;
        utterance.pitch = 1;
        utterance.volume = 1;
        
        window.speechSynthesis.speak(utterance);
    }
}

function executePlan(scheduleId) {
    const schedule = system.schedules.find(s => s.id === scheduleId);
    const patient = system.patients.find(p => p.id === schedule.patientId);
    const plan = system.plans.find(p => p.id === schedule.planId);
    
    let targetArea = patient.targetArea;
    if (typeof targetArea === 'string') {
        try { targetArea = JSON.parse(targetArea); } catch(e) { targetArea = null; }
    }
    
    let dose = plan.dose || plan.prescribedDose || 0;
    let fractionDose = plan.fractionDose || 0;
    let fractionCount = plan.fractionCount || 0;
    
    if (dose === 0 && targetArea) {
        dose = targetArea.prescribedDose || 0;
        fractionCount = targetArea.fractionCount || fractionCount;
    }
    
    if (fractionDose === 0 && dose > 0 && fractionCount > 0) {
        fractionDose = (dose / fractionCount).toFixed(2);
    }
    
    const content = `
        <h2>执行治疗 - ${patient.name}</h2>
        <div class="info-card">
            <h3>计划信息</h3>
            <div class="info-row">
                <span class="info-label">计划ID:</span>
                <span class="info-value">${plan.id}</span>
            </div>
            <div class="info-row">
                <span class="info-label">总剂量:</span>
                <span class="info-value">${dose} Gy</span>
            </div>
            <div class="info-row">
                <span class="info-label">单次剂量:</span>
                <span class="info-value">${fractionDose} Gy</span>
            </div>
            <div class="info-row">
                <span class="info-label">当前进度:</span>
                <span class="info-value">${schedule.completedFractions}/${schedule.totalFractions} 次</span>
            </div>
        </div>
        <form id="executionForm">
            <div class="form-group">
                <label>治疗日期</label>
                <input type="date" id="treatmentDate" required value="${new Date().toISOString().split('T')[0]}">
            </div>
            <div class="form-group">
                <label>治疗时间</label>
                <input type="time" id="executionTime" required>
            </div>
            <div class="form-group">
                <label>治疗备注</label>
                <textarea id="executionNote"></textarea>
            </div>
            <button type="submit" class="btn-submit">确认执行</button>
        </form>
    `;
    system.showModal(content);

    document.getElementById('executionForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const patient = system.patients.find(p => p.id === schedule.patientId);
        
        let targetArea = patient.targetArea;
        if (typeof targetArea === 'string') {
            try { targetArea = JSON.parse(targetArea); } catch(e) { targetArea = null; }
        }
        
        let dose = plan.dose || plan.prescribedDose || 0;
        let fractionDose = plan.fractionDose || 0;
        let fractionCount = plan.fractionCount || 0;
        
        if (dose === 0 && targetArea) {
            dose = targetArea.prescribedDose || 0;
            fractionCount = targetArea.fractionCount || fractionCount;
        }
        
        if (fractionDose === 0 && dose > 0 && fractionCount > 0) {
            fractionDose = (dose / fractionCount).toFixed(2);
        }
        
        const record = {
            id: system.generateId('TR'),
            patientId: schedule.patientId,
            planId: schedule.planId,
            scheduleId: scheduleId,
            fractionNumber: schedule.completedFractions + 1,
            treatmentDate: document.getElementById('treatmentDate').value,
            treatmentTime: document.getElementById('executionTime').value,
            dose: parseFloat(fractionDose),
            note: document.getElementById('executionNote').value,
            technician: '技师',
            creationDate: new Date().toISOString().split('T')[0]
        };
        system.treatmentRecords.push(record);
        
        schedule.completedFractions++;
        if (schedule.completedFractions >= schedule.totalFractions) {
            schedule.status = '已完成';
            patient.status = '治疗完成';
        }
        
        const communication = {
            id: system.generateId('C'),
            patientId: patient.id,
            patientName: patient.name,
            patientPhone: patient.phone,
            content: `您好，${patient.name}，您今天的放疗治疗已准备就绪，请按时到达治疗室。治疗时间：${document.getElementById('treatmentDate').value} ${document.getElementById('executionTime').value}`,
            type: '治疗通知',
            sender: '技师',
            creationDate: new Date().toISOString().split('T')[0]
        };
        system.communicationRecords.push(communication);
        
        system.quickSave(['schedules', 'patients', 'communicationRecords']);
        
        alert(`已发送治疗通知给患者 ${patient.name}\n手机号：${patient.phone}\n\n${communication.content}`);
        
        system.closeModal();
        showPlanExecution();
    });
}

async function showTempRegister() {
    const content = `
        <h2>临时登记新患者</h2>
        <form id="tempRegisterForm">
            <div class="form-group">
                <label>患者姓名</label>
                <input type="text" id="tempPatientName" required>
            </div>
            <div class="form-group">
                <label>年龄</label>
                <input type="number" id="tempPatientAge" required min="1">
            </div>
            <div class="form-group">
                <label>手机号</label>
                <input type="tel" id="tempPatientPhone" required pattern="[0-9]{11}">
            </div>
            <div class="form-group">
                <label>放疗部位</label>
                <select id="tempRadiotherapySite" required>
                    <option value="">请选择</option>
                    <option value="头部">头部</option>
                    <option value="胸部">胸部</option>
                    <option value="腹部">腹部</option>
                    <option value="肺部">肺部</option>
                    <option value="四肢">四肢</option>
                </select>
            </div>
            <div class="form-group">
                <label>治疗方式</label>
                <select id="tempTreatmentMethod" required>
                    <option value="">请选择</option>
                    <option value="调强放疗（IMRT）">调强放疗（IMRT）</option>
                    <option value="三维适型（3DCRT）">三维适型（3DCRT）</option>
                    <option value="弧形调强（VMAT）">弧形调强（VMAT）</option>
                    <option value="后装">后装</option>
                    <option value="穿刺">穿刺</option>
                    <option value="普放">普放</option>
                    <option value="大分割">大分割</option>
                    <option value="立体定向放射外科（SRS）">立体定向放射外科（SRS）</option>
                </select>
            </div>
            <div class="form-group">
                <label>总次数</label>
                <input type="number" id="tempFractionCount" required min="1">
            </div>
            <div class="form-group">
                <label>单次剂量 (Gy)</label>
                <input type="number" id="tempFractionDose" required min="0.1" step="0.1">
            </div>
            <div class="form-group">
                <label>备注</label>
                <textarea id="tempRegisterNote"></textarea>
            </div>
            <button type="submit" class="btn-submit" id="tempRegisterSubmitBtn">登记患者</button>
        </form>
    `;
    system.showModal(content);

    document.getElementById('tempRegisterForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const submitBtn = document.getElementById('tempRegisterSubmitBtn');
        if (submitBtn.disabled) return;
        
        const patientName = document.getElementById('tempPatientName').value.trim();
        const patientPhone = document.getElementById('tempPatientPhone').value.trim();
        const patientAge = document.getElementById('tempPatientAge').value;
        const patientSite = document.getElementById('tempRadiotherapySite').value;
        
        const duplicatePatients = system.patients.filter(p => {
            if (p.name !== patientName) return false;
            const phoneMatch = patientPhone && p.phone === patientPhone;
            const ageMatch = p.age === patientAge;
            const siteMatch = p.radiotherapySite === patientSite || p.bodyPart === patientSite;
            return phoneMatch || ageMatch || siteMatch;
        });
        
        if (duplicatePatients.length > 0) {
            const duplicateList = duplicatePatients.map(p => {
                const matchReason = [];
                if (patientPhone && p.phone === patientPhone) matchReason.push('手机号相同');
                if (p.age === patientAge) matchReason.push('年龄相同');
                if (p.radiotherapySite === patientSite || p.bodyPart === patientSite) matchReason.push('放疗部位相同');
                return `${p.name} (${p.id}) - ${matchReason.join('、')} - 状态: ${p.status}`;
            }).join('\n');
            
            const confirmMsg = `检测到可能重复的患者:\n\n${duplicateList}\n\n是否仍要继续登记？`;
            if (!confirm(confirmMsg)) {
                return;
            }
        }
        
        submitBtn.disabled = true;
        submitBtn.textContent = '提交中...';
        
        const patient = {
            id: system.generateId('P'),
            name: patientName,
            age: patientAge,
            phone: patientPhone,
            radiotherapySite: patientSite,
            treatmentMethod: document.getElementById('tempTreatmentMethod').value,
            status: '待治疗',
            registrationDate: new Date().toISOString().split('T')[0],
            isTemp: true
        };
        system.patients.push(patient);
        
        const plan = {
            id: system.generateId('PL'),
            patientId: patient.id,
            name: '临时计划',
            dose: parseFloat(document.getElementById('tempFractionDose').value) * parseInt(document.getElementById('tempFractionCount').value),
            fractionDose: parseFloat(document.getElementById('tempFractionDose').value),
            fractionCount: parseInt(document.getElementById('tempFractionCount').value),
            treatmentMethod: document.getElementById('tempTreatmentMethod').value,
            description: '临时治疗计划',
            status: '已确认',
            creationDate: new Date().toISOString().split('T')[0]
        };
        system.plans.push(plan);
        
        // 只保存新患者和计划到 Supabase
        try {
            const db = window.db;
            if (db && db.patients && db.plans) {
                await db.patients.create({
                    id: patient.id,
                    name: patient.name,
                    age: patient.age,
                    phone: patient.phone,
                    radiotherapySite: patient.radiotherapySite,
                    status: patient.status,
                    registrationDate: patient.registrationDate,
                    created_at: new Date().toISOString()
                });
                await db.plans.create({
                    id: plan.id,
                    patientId: plan.patientId,
                    name: plan.name,
                    dose: plan.dose,
                    fractionDose: plan.fractionDose,
                    fractionCount: plan.fractionCount,
                    status: plan.status,
                    created_at: new Date().toISOString()
                });
                console.log('患者和计划已保存到云端');
            }
        } catch (error) {
            console.error('保存失败:', error);
            submitBtn.disabled = false;
            submitBtn.textContent = '登记患者';
            alert('保存失败，请重试');
            return;
        }
        
        submitBtn.disabled = false;
        submitBtn.textContent = '登记患者';
        system.closeModal();
    });
}

async function showTempTreatment() {
    const patients = system.patients.filter(p => p.status === '待治疗' || p.status === '治疗中');
    
    if (patients.length === 0) {
        const content = `
            <h2>临时添加治疗</h2>
            <div class="alert alert-info">暂无待治疗的患者</div>
        `;
        system.showModal(content);
        return;
    }

    let patientList = patients.map(p => {
        const schedule = system.schedules.find(s => s.patientId === p.id && s.status !== '已完成');
        const plan = schedule ? system.plans.find(pl => pl.id === schedule.planId) : null;
        return `
            <div class="info-card">
                <h3>${p.name} (${p.id})</h3>
                <div class="info-row">
                    <span class="info-label">状态:</span>
                    <span class="info-value"><span class="status-badge status-${p.status === '待治疗' ? 'pending' : 'inprogress'}">${p.status}</span></span>
                </div>
                ${schedule ? `
                <div class="info-row">
                    <span class="info-label">计划:</span>
                    <span class="info-value">${plan?.id || '无'}</span>
                </div>
                <div class="info-row">
                    <span class="info-label">已完成:</span>
                    <span class="info-value">${schedule?.completedFractions || 0}/${schedule?.totalFractions || 0} 次</span>
                </div>
                ` : ''}
                <button class="action-btn" onclick="addTempTreatment('${p.id}')">添加治疗</button>
            </div>
        `;
    }).join('');

    const content = `
        <h2>临时添加治疗</h2>
        <div>${patientList}</div>
    `;
    system.showModal(content);
}

function addTempTreatment(patientId) {
    const patient = system.patients.find(p => p.id === patientId);
    const schedule = system.schedules.find(s => s.patientId === patientId && s.status !== '已完成');
    const plan = schedule ? system.plans.find(pl => pl.id === schedule.planId) : null;
    
    let targetArea = patient.targetArea;
    if (typeof targetArea === 'string') {
        try { targetArea = JSON.parse(targetArea); } catch(e) { targetArea = null; }
    }
    
    let dose = plan?.dose || plan?.prescribedDose || 0;
    let fractionDose = plan?.fractionDose || 0;
    let fractionCount = plan?.fractionCount || 0;
    
    if (dose === 0 && targetArea) {
        dose = targetArea.prescribedDose || 0;
        fractionCount = targetArea.fractionCount || fractionCount;
    }
    
    if (fractionDose === 0 && dose > 0 && fractionCount > 0) {
        fractionDose = (dose / fractionCount).toFixed(2);
    }
    
    const content = `
        <h2>添加治疗 - ${patient.name}</h2>
        <form id="tempTreatmentForm">
            <div class="form-group">
                <label>患者姓名</label>
                <input type="text" value="${patient.name}" readonly style="background-color: #f5f5f5;">
            </div>
            <div class="form-group">
                <label>计划ID</label>
                <input type="text" value="${plan?.id || '无'}" readonly style="background-color: #f5f5f5;">
            </div>
            <div class="form-group">
                <label>单次剂量</label>
                <input type="number" value="${fractionDose}" readonly style="background-color: #f5f5f5;">
            </div>
            <div class="form-group">
                <label>治疗日期</label>
                <input type="date" id="tempTreatmentDate" required>
            </div>
            <div class="form-group">
                <label>治疗时间</label>
                <input type="time" id="tempTreatmentTime" required>
            </div>
            <div class="form-group">
                <label>治疗备注</label>
                <textarea id="tempTreatmentNote"></textarea>
            </div>
            <button type="submit" class="btn-submit">确认添加</button>
        </form>
    `;
    system.showModal(content);

    document.getElementById('tempTreatmentForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const record = {
            id: system.generateId('TR'),
            patientId: patientId,
            planId: plan?.id || '',
            scheduleId: schedule?.id || '',
            fractionNumber: (schedule?.completedFractions || 0) + 1,
            treatmentDate: document.getElementById('tempTreatmentDate').value,
            treatmentTime: document.getElementById('tempTreatmentTime').value,
            dose: parseFloat(fractionDose),
            note: document.getElementById('tempTreatmentNote').value,
            technician: '技师',
            creationDate: new Date().toISOString().split('T')[0],
            isTemp: true
        };
        system.treatmentRecords.push(record);
        
        if (schedule) {
            schedule.completedFractions++;
            if (schedule.completedFractions >= schedule.totalFractions) {
                schedule.status = '已完成';
                patient.status = '治疗完成';
            }
        }
        
        localStorage.setItem('radiotherapy_treatmentRecords', JSON.stringify(system.treatmentRecords));
        localStorage.setItem('radiotherapy_schedules', JSON.stringify(system.schedules));
        localStorage.setItem('radiotherapy_patients', JSON.stringify(system.patients));
        
        const db = window.db;
        if (db && db.treatments) {
            try {
                const treatmentData = {
                    id: record.id,
                    patientid: record.patientId,
                    planid: record.planId,
                    scheduleid: record.scheduleId,
                    fractionnumber: record.fractionNumber,
                    treatmentdate: record.treatmentDate,
                    treatmenttime: record.treatmentTime,
                    dose: record.dose,
                    note: record.note,
                    technician: record.technician,
                    created_at: new Date().toISOString()
                };
                await db.treatments.create(treatmentData);
            } catch (err) {
                console.error('保存临时治疗记录到云端失败:', err);
            }
        }
        
        system.closeModal();
        showTempTreatment();
    });
}

function showTechnicianStatistics() {
    const patients = system.patients;
    const plans = system.plans;
    const schedules = system.schedules;
    const treatmentRecords = system.treatmentRecords;
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();
    
    const totalTreatments = treatmentRecords.length;
    
    const monthlyRecords = treatmentRecords.filter(r => {
        if (!r.treatmentDate && !r.created_at) return false;
        const dateStr = r.treatmentDate || r.created_at;
        const date = new Date(dateStr);
        return date.getFullYear() === currentYear && date.getMonth() === currentMonth;
    });
    
    const yearlyRecords = treatmentRecords.filter(r => {
        if (!r.treatmentDate && !r.created_at) return false;
        const dateStr = r.treatmentDate || r.created_at;
        const date = new Date(dateStr);
        return date.getFullYear() === currentYear;
    });
    
    const completedPatients = patients.filter(p => {
        const schedule = schedules.find(s => s.patientId === p.id);
        return schedule && schedule.status === '已完成';
    });
    
    const inProgressPatients = patients.filter(p => {
        const schedule = schedules.find(s => s.patientId === p.id);
        return schedule && schedule.status !== '已完成' && schedule.completedFractions > 0;
    });
    
    const dailyStats = {};
    treatmentRecords.forEach(r => {
        const dateStr = r.treatmentDate || (r.created_at ? r.created_at.split('T')[0] : null);
        if (dateStr) {
            dailyStats[dateStr] = (dailyStats[dateStr] || 0) + 1;
        }
    });
    
    const recentDays = Object.entries(dailyStats)
        .sort((a, b) => b[0].localeCompare(a[0]))
        .slice(0, 7);
    
    const maxDailyCount = Math.max(...recentDays.map(d => d[1]), 1);
    let dailyHTML = recentDays.map(([date, count]) => `
        <div style="margin-bottom: 8px;">
            <div style="display: flex; justify-content: space-between; margin-bottom: 2px;">
                <span style="font-size: 12px;">${date}</span>
                <span style="font-size: 12px; font-weight: bold;">${count}次</span>
            </div>
            <div style="background: #e0e0e0; border-radius: 4px; height: 16px; overflow: hidden;">
                <div style="background: linear-gradient(90deg, #4CAF50, #81C784); height: 100%; width: ${(count/maxDailyCount)*100}%; border-radius: 4px;"></div>
            </div>
        </div>
    `).join('');
    
    const monthlyPatientList = monthlyRecords.map(record => {
        const patient = patients.find(p => p.id === record.patientId);
        if (!patient) return '';
        return `
            <tr style="border-bottom: 1px solid #eee;">
                <td style="padding: 8px;">${patient.name}</td>
                <td style="padding: 8px;">${record.treatmentDate || '-'}</td>
                <td style="padding: 8px;">${record.treatmentTime || '-'}</td>
                <td style="padding: 8px;">${record.dose || '-'} Gy</td>
            </tr>
        `;
    }).join('');
    
    const content = `
        <style>
            .stats-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 15px; margin-bottom: 20px; }
            @media (max-width: 600px) { .stats-grid { grid-template-columns: 1fr; } }
            .export-btn { padding: 8px 16px; margin: 5px; border: none; border-radius: 6px; cursor: pointer; font-size: 13px; transition: all 0.2s; }
            .export-btn:hover { transform: translateY(-2px); box-shadow: 0 2px 8px rgba(0,0,0,0.2); }
        </style>
        <h2>📊 技师工作统计</h2>
        
        <div class="info-card" style="margin-bottom: 20px; background: #f5f5f5;">
            <h3 style="margin-bottom: 10px;">📤 导出统计报告</h3>
            <div style="display: flex; flex-wrap: nowrap; gap: 8px; overflow-x: auto;">
                <button class="export-btn" style="background: #4CAF50; color: white; white-space: nowrap;" onclick="exportTechnicianToExcel()">
                    📊 导出Excel
                </button>
                <button class="export-btn" style="background: #f44336; color: white; white-space: nowrap;" onclick="exportTechnicianToPDF()">
                    📄 导出PDF
                </button>
                <button class="export-btn" style="background: #2196F3; color: white; white-space: nowrap;" onclick="exportTechnicianToText()">
                    📝 导出文本
                </button>
                <button class="export-btn" style="background: #9C27B0; color: white; white-space: nowrap;" onclick="exportTechnicianToImage()">
                    🖼️ 保存到相册
                </button>
            </div>
        </div>
        
        <div class="stats-grid">
            <div class="info-card" style="text-align: center; background: linear-gradient(135deg, #e8f5e9, #c8e6c9);">
                <h3 style="color: #2e7d32; margin-bottom: 10px;">总治疗次数</h3>
                <p style="font-size: 48px; font-weight: bold; color: #2e7d32; margin: 0;">${totalTreatments}</p>
                <p style="color: #666; font-size: 12px; margin-top: 5px;">累计完成</p>
            </div>
            <div class="info-card" style="text-align: center; background: linear-gradient(135deg, #fff3e0, #ffe0b2);">
                <h3 style="color: #e65100; margin-bottom: 10px;">疗程完成</h3>
                <p style="font-size: 48px; font-weight: bold; color: #e65100; margin: 0;">${completedPatients.length}</p>
                <p style="color: #666; font-size: 12px; margin-top: 5px;">患者数量</p>
            </div>
        </div>
        
        <div class="stats-grid">
            <div class="info-card" style="text-align: center; background: linear-gradient(135deg, #e3f2fd, #bbdefb);">
                <h3 style="color: #1565c0; margin-bottom: 10px;">本月治疗</h3>
                <p style="font-size: 36px; font-weight: bold; color: #1565c0; margin: 0;">${monthlyRecords.length}</p>
                <p style="color: #666; font-size: 12px; margin-top: 5px;">${currentYear}年${currentMonth + 1}月</p>
            </div>
            <div class="info-card" style="text-align: center; background: linear-gradient(135deg, #fce4ec, #f8bbd9);">
                <h3 style="color: #c2185b; margin-bottom: 10px;">本年治疗</h3>
                <p style="font-size: 36px; font-weight: bold; color: #c2185b; margin: 0;">${yearlyRecords.length}</p>
                <p style="color: #666; font-size: 12px; margin-top: 5px;">${currentYear}年</p>
            </div>
        </div>
        
        <div class="stats-grid">
            <div class="info-card" style="text-align: center; background: linear-gradient(135deg, #f3e5f5, #e1bee7);">
                <h3 style="color: #7b1fa2; margin-bottom: 10px;">治疗中患者</h3>
                <p style="font-size: 36px; font-weight: bold; color: #7b1fa2; margin: 0;">${inProgressPatients.length}</p>
                <p style="color: #666; font-size: 12px; margin-top: 5px;">正在进行</p>
            </div>
            <div class="info-card" style="text-align: center; background: linear-gradient(135deg, #e0f2f1, #b2dfdb);">
                <h3 style="color: #00695c; margin-bottom: 10px;">今日治疗</h3>
                <p style="font-size: 36px; font-weight: bold; color: #00695c; margin: 0;">${dailyStats[now.toISOString().split('T')[0]] || 0}</p>
                <p style="color: #666; font-size: 12px; margin-top: 5px;">${now.toISOString().split('T')[0]}</p>
            </div>
        </div>
        
        <div class="info-card" style="margin-bottom: 20px;">
            <h3>📈 近7日治疗统计</h3>
            ${dailyHTML || '<p style="color: #666;">暂无数据</p>'}
        </div>
        
        <div class="info-card">
            <h3>📋 ${currentYear}年${currentMonth + 1}月治疗详情 (${monthlyRecords.length}次)</h3>
            <div style="overflow-x: auto; max-height: 300px; overflow-y: auto;">
                <table style="width: 100%; border-collapse: collapse;">
                    <thead>
                        <tr style="background: #f5f5f5;">
                            <th style="padding: 10px; text-align: left;">患者姓名</th>
                            <th style="padding: 10px; text-align: left;">治疗日期</th>
                            <th style="padding: 10px; text-align: left;">治疗时间</th>
                            <th style="padding: 10px; text-align: left;">剂量</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${monthlyPatientList || '<tr><td colspan="4" style="text-align: center; padding: 20px; color: #666;">本月暂无数据</td></tr>'}
                    </tbody>
                </table>
            </div>
        </div>
    `;
    system.showModal(content);
}

function showCompletedTreatmentPatients() {
    const completedPatients = system.patients.filter(p => {
        const records = system.treatmentRecords.filter(tr => tr.patientId === p.id);
        const plan = system.plans.find(pl => pl.patientId === p.id);
        
        if (!plan) return false;
        
        const totalFractions = plan.fractions || plan.totalFractions || 0;
        return totalFractions > 0 && records.length >= totalFractions;
    });
    
    if (completedPatients.length === 0) {
        const content = `
            <h2>疗程结束患者</h2>
            <div class="alert alert-info">暂无疗程结束的患者</div>
        `;
        system.showModal(content);
        return;
    }
    
    let patientList = completedPatients.map(patient => {
        const plan = system.plans.find(pl => pl.patientId === patient.id);
        const records = system.treatmentRecords.filter(tr => tr.patientId === patient.id);
        const totalFractions = plan?.fractions || plan?.totalFractions || 0;
        
        return `
            <div class="info-card" style="margin-bottom: 15px; border-left: 4px solid #4CAF50;">
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
                    <h3 style="margin: 0;">${patient.name}</h3>
                    <span class="status-badge" style="background: #4CAF50; color: white;">疗程完成</span>
                </div>
                <div class="info-row">
                    <span class="info-label">患者ID:</span>
                    <span class="info-value">${patient.id}</span>
                </div>
                <div class="info-row">
                    <span class="info-label">诊断:</span>
                    <span class="info-value">${patient.diagnosis || '未设置'}</span>
                </div>
                <div class="info-row">
                    <span class="info-label">计划分割次数:</span>
                    <span class="info-value">${totalFractions} 次</span>
                </div>
                <div class="info-row">
                    <span class="info-label">已完成次数:</span>
                    <span class="info-value" style="color: #4CAF50; font-weight: bold;">${records.length} 次</span>
                </div>
                <div class="info-row">
                    <span class="info-label">完成日期:</span>
                    <span class="info-value">${records[records.length - 1]?.treatmentDate || '-'}</span>
                </div>
                <div style="margin-top: 15px; display: flex; gap: 10px;">
                    <button class="btn-submit" style="flex: 1; background: #2196F3;" onclick="showPatientTreatmentHistory('${patient.id}')">
                        📋 查看详情
                    </button>
                    <button class="btn-submit" style="flex: 1; background: #ff9800;" onclick="markTreatmentComplete('${patient.id}')">
                        ✓ 确认结束
                    </button>
                </div>
            </div>
        `;
    }).join('');
    
    const content = `
        <h2>✅ 疗程结束患者</h2>
        <p style="color: #666; margin-bottom: 15px;">共 ${completedPatients.length} 位患者已完成疗程</p>
        <div>${patientList}</div>
    `;
    system.showModal(content);
}

function showPatientTreatmentHistory(patientId) {
    const patient = system.patients.find(p => p.id === patientId);
    if (!patient) return;
    
    const records = system.treatmentRecords.filter(tr => tr.patientId === patientId);
    const plan = system.plans.find(pl => pl.patientId === patientId);
    
    let recordsHTML = records.map((record, index) => `
        <tr style="border-bottom: 1px solid #eee;">
            <td style="padding: 8px;">${index + 1}</td>
            <td style="padding: 8px;">${record.treatmentDate}</td>
            <td style="padding: 8px;">${record.treatmentTime || '-'}</td>
            <td style="padding: 8px;">${record.dose || '-'} Gy</td>
            <td style="padding: 8px;">${record.technician || '-'}</td>
        </tr>
    `).join('');
    
    const content = `
        <h2>📋 ${patient.name} - 治疗记录</h2>
        <div class="info-card">
            <div class="info-row">
                <span class="info-label">计划分割次数:</span>
                <span class="info-value">${plan?.fractions || plan?.totalFractions || '-'} 次</span>
            </div>
            <div class="info-row">
                <span class="info-label">已完成次数:</span>
                <span class="info-value">${records.length} 次</span>
            </div>
        </div>
        <div class="info-card">
            <h3>治疗明细</h3>
            <table style="width: 100%; border-collapse: collapse;">
                <thead>
                    <tr style="background: #f5f5f5;">
                        <th style="padding: 10px; text-align: left;">次数</th>
                        <th style="padding: 10px; text-align: left;">日期</th>
                        <th style="padding: 10px; text-align: left;">时间</th>
                        <th style="padding: 10px; text-align: left;">剂量</th>
                        <th style="padding: 10px; text-align: left;">技师</th>
                    </tr>
                </thead>
                <tbody>
                    ${recordsHTML || '<tr><td colspan="5" style="text-align: center; padding: 20px; color: #666;">暂无记录</td></tr>'}
                </tbody>
            </table>
        </div>
    `;
    system.showModal(content);
}

async function markTreatmentComplete(patientId) {
    const patient = system.patients.find(p => p.id === patientId);
    if (!patient) return;
    
    patient.status = '治疗完成';
    patient.treatmentCompleteDate = new Date().toISOString().split('T')[0];
    
    const db = window.db;
    if (db && db.patients && db.patients.update) {
        try {
            await db.patients.update(patient.id, {
                status: '治疗完成',
                treatmentcompletedate: patient.treatmentCompleteDate
            });
            console.log('疗程结束状态已保存到云端');
        } catch (err) {
            console.error('保存疗程结束状态失败:', err);
        }
    }
    
    localStorage.setItem('radiotherapy_patients', JSON.stringify(system.patients));
    
    showCompletedTreatmentPatients();
}

function showTreatmentRecord() {
    if (system.treatmentRecords.length === 0) {
        const content = `
            <h2>治疗记录</h2>
            <div class="alert alert-info">暂无治疗记录</div>
        `;
        system.showModal(content);
        return;
    }

    let recordsHtml = system.treatmentRecords.map(record => {
        const patient = system.patients.find(p => p.id === record.patientId);
        const plan = system.plans.find(p => p.id === record.planId);
        return `
            <div class="info-card">
                <h3>${patient.name} - 第 ${record.fractionNumber} 次治疗</h3>
                <div class="info-row">
                    <span class="info-label">治疗日期:</span>
                    <span class="info-value">${record.treatmentDate}</span>
                </div>
                <div class="info-row">
                    <span class="info-label">治疗时间:</span>
                    <span class="info-value">${record.treatmentTime}</span>
                </div>
                <div class="info-row">
                    <span class="info-label">剂量:</span>
                    <span class="info-value">${record.dose} Gy</span>
                </div>
                <div class="info-row">
                    <span class="info-label">技师:</span>
                    <span class="info-value">${record.technician}</span>
                </div>
            </div>
        `;
    }).join('');

    const content = `
        <h2>治疗记录</h2>
        <div>${recordsHtml}</div>
    `;
    system.showModal(content);
}

async function showPaymentCollection() {
    const patientsWithTreatment = system.patients.filter(p => {
        const records = system.treatmentRecords.filter(tr => tr.patientId === p.id);
        return records.length > 0;
    });
    
    if (patientsWithTreatment.length === 0) {
        const content = `
            <h2>收费管理</h2>
            <div class="alert alert-info">暂无需要收费的患者</div>
        `;
        system.showModal(content);
        return;
    }

    const patientListHTML = generatePatientPaymentList(patientsWithTreatment);

    const content = `
        <h2>收费管理</h2>
        <div style="margin-bottom: 15px; position: relative;">
            <input type="text" id="paymentSearchInput" placeholder="搜索患者姓名或ID..." 
                   oninput="filterPaymentPatients()" 
                   style="width: 100%; padding: 10px 35px 10px 10px; border: 1px solid #ddd; border-radius: 5px; font-size: 14px; box-sizing: border-box;">
            <button onclick="clearPaymentSearch()" 
                    style="position: absolute; right: 8px; top: 50%; transform: translateY(-50%); background: none; border: none; cursor: pointer; color: #999; font-size: 18px;">
                ✕
            </button>
        </div>
        <div id="paymentPatientList">${patientListHTML}</div>
    `;
    system.showModal(content);
}

function generatePatientPaymentList(patients) {
    return patients.map(p => {
        const records = system.treatmentRecords.filter(tr => tr.patientId === p.id);
        const paidRecords = system.paymentRecords.filter(pr => pr.patientId === p.id);
        const unpaidCount = records.length - paidRecords.reduce((sum, pr) => sum + (pr.count || 1), 0);
        
        if (unpaidCount <= 0) return '';
        
        return `
            <div class="info-card payment-patient-card" data-name="${p.name}" data-id="${p.id}">
                <h3>${p.name} (${p.id})</h3>
                <div class="info-row">
                    <span class="info-label">已治疗次数:</span>
                    <span class="info-value">${records.length} 次</span>
                </div>
                <div class="info-row">
                    <span class="info-label">已收费次数:</span>
                    <span class="info-value">${paidRecords.reduce((sum, pr) => sum + (pr.count || 1), 0)} 次</span>
                </div>
                <div class="info-row">
                    <span class="info-label">待收费次数:</span>
                    <span class="info-value" style="color: #f44336; font-weight: bold;">${unpaidCount} 次</span>
                </div>
                <button class="action-btn" onclick="collectPayment('${p.id}', ${unpaidCount})">收费</button>
            </div>
        `;
    }).join('');
}

function filterPaymentPatients() {
    const searchText = document.getElementById('paymentSearchInput').value.toLowerCase().trim();
    const cards = document.querySelectorAll('.payment-patient-card');
    
    cards.forEach(card => {
        const name = card.dataset.name.toLowerCase();
        const id = card.dataset.id.toLowerCase();
        
        if (searchText === '' || name.includes(searchText) || id.includes(searchText)) {
            card.style.display = 'block';
        } else {
            card.style.display = 'none';
        }
    });
}

function clearPaymentSearch() {
    document.getElementById('paymentSearchInput').value = '';
    filterPaymentPatients();
}

function collectPayment(patientId, count) {
    const patient = system.patients.find(p => p.id === patientId);
    const records = system.treatmentRecords.filter(tr => tr.patientId === patientId);
    const paidRecords = system.paymentRecords.filter(pr => pr.patientId === patientId);
    const pricePerFraction = 500;
    
    const content = `
        <h2>收费 - ${patient.name}</h2>
        <div class="info-card">
            <h3>收费信息</h3>
            <div class="info-row">
                <span class="info-label">待收费次数:</span>
                <span class="info-value">${count} 次</span>
            </div>
        </div>
        <form id="paymentForm">
            <div class="form-group">
                <label>收费次数</label>
                <input type="number" id="paymentCount" required min="1" max="${count}" value="${count}">
            </div>
            <div class="form-group">
                <label>支付方式</label>
                <select id="paymentMethod" required>
                    <option value="cash">现金</option>
                    <option value="card">刷卡</option>
                    <option value="mobile">移动支付</option>
                </select>
            </div>
            <div class="form-group">
                <label>备注</label>
                <textarea id="paymentNote"></textarea>
            </div>
            <button type="submit" class="btn-submit">确认收费</button>
        </form>
    `;
    system.showModal(content);

    document.getElementById('paymentForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const paymentCount = parseInt(document.getElementById('paymentCount').value);
        const totalAmount = paymentCount * pricePerFraction;
        
        const payment = {
            id: system.generateId('PAY'),
            patientId: patientId,
            count: paymentCount,
            amount: totalAmount,
            paymentMethod: document.getElementById('paymentMethod').value,
            note: document.getElementById('paymentNote').value,
            cashier: '收费员',
            paymentDate: new Date().toISOString().split('T')[0]
        };
        system.paymentRecords.push(payment);
        system.quickSave(['paymentRecords']);
        system.closeModal();
        showPaymentCollection();
    });
}

function showPaymentHistory() {
    if (system.paymentRecords.length === 0) {
        const content = `
            <h2>收费记录</h2>
            <div class="alert alert-info">暂无收费记录</div>
        `;
        system.showModal(content);
        return;
    }

    let recordsHtml = system.paymentRecords.map(record => {
        const patient = system.patients.find(p => p.id === record.patientId);
        return `
            <div class="info-card">
                <h3>${patient.name} - 收费记录 ${record.id}</h3>
                <div class="info-row">
                    <span class="info-label">收费次数:</span>
                    <span class="info-value">${record.count} 次</span>
                </div>
                <div class="info-row">
                    <span class="info-label">金额:</span>
                    <span class="info-value">¥${record.amount}</span>
                </div>
                <div class="info-row">
                    <span class="info-label">支付方式:</span>
                    <span class="info-value">${record.paymentMethod}</span>
                </div>
                <div class="info-row">
                    <span class="info-label">收费日期:</span>
                    <span class="info-value">${record.paymentDate}</span>
                </div>
            </div>
        `;
    }).join('');

    const content = `
        <h2>收费记录</h2>
        <div>${recordsHtml}</div>
    `;
    system.showModal(content);
}

function showCoordinatorPatients() {
    const scheduledPatients = system.schedules.filter(s => s.status !== '已完成');
    
    if (scheduledPatients.length === 0) {
        const content = `
            <h2>患者列表</h2>
            <div class="alert alert-info">暂无患者信息</div>
        `;
        system.showModal(content);
        return;
    }

    const patientData = scheduledPatients.map(s => {
        const patient = system.patients.find(p => p.id === s.patientId);
        const plan = system.plans.find(p => p.id === s.planId);
        
        if (!patient || !plan) return null;
        
        let targetArea = patient.targetArea;
        if (typeof targetArea === 'string') {
            try { targetArea = JSON.parse(targetArea); } catch(e) { targetArea = null; }
        }
        
        let dose = plan.dose || plan.prescribedDose || 0;
        let fractionDose = plan.fractionDose || 0;
        let fractionCount = plan.fractionCount || 0;
        
        if (dose === 0 && targetArea) {
            dose = targetArea.prescribedDose || 0;
            fractionCount = targetArea.fractionCount || fractionCount;
        }
        
        if (fractionDose === 0 && dose > 0 && fractionCount > 0) {
            fractionDose = (dose / fractionCount).toFixed(2);
        }
        
        const progress = s.totalFractions > 0 ? Math.round((s.completedFractions / s.totalFractions) * 100) : 0;
        
        return {
            patient,
            schedule: s,
            plan,
            dose,
            fractionDose,
            fractionCount,
            progress
        };
    }).filter(Boolean);

    const content = `
        <h2>患者列表</h2>
        <p style="color: #666; margin-bottom: 15px;">共 ${patientData.length} 位患者正在治疗中</p>
        <div id="patientListContainer"></div>
    `;
    system.showModal(content);
    
    setTimeout(() => {
        if (window.Pagination) {
            Pagination.create({
                container: document.getElementById('patientListContainer'),
                data: patientData,
                pageSize: 10,
                renderItem: (item, index) => {
                    const { patient, schedule, dose, fractionDose, progress } = item;
                    const appointmentTime = patient.appointmentTime || '';
                    
                    return `
                        <div class="info-card" style="padding: 15px; margin-bottom: 10px;">
                            <h3 style="margin: 0 0 10px 0;">${patient.name} (${patient.id})</h3>
                            <div class="info-row">
                                <span class="info-label">状态:</span>
                                <span class="info-value"><span class="status-badge status-inprogress">${patient.status}</span></span>
                            </div>
                            <div class="info-row">
                                <span class="info-label">治疗进度:</span>
                                <span class="info-value">${schedule.completedFractions}/${schedule.totalFractions} 次 (${progress}%)</span>
                            </div>
                            <div class="info-row">
                                <span class="info-label">总剂量:</span>
                                <span class="info-value">${dose} Gy</span>
                            </div>
                            <div class="info-row">
                                <span class="info-label">单次剂量:</span>
                                <span class="info-value">${fractionDose} Gy</span>
                            </div>
                            <div class="info-row">
                                <span class="info-label">手机号:</span>
                                <span class="info-value">${patient.phone || '-'}</span>
                            </div>
                            <div class="info-row">
                                <span class="info-label">预约时间:</span>
                                <span class="info-value" style="color: ${appointmentTime ? '#4CAF50' : '#666'}; font-weight: ${appointmentTime ? 'bold' : 'normal'};">${appointmentTime || '未安排'}</span>
                            </div>
                            <div style="display: flex; gap: 10px; margin-top: 10px;">
                                <button class="action-btn" style="flex: 1; background: #2196F3;" onclick="editPatientPhone('${patient.id}')">更改电话</button>
                                <button class="action-btn" style="flex: 1; background: #FF9800;" onclick="schedulePatientTime('${patient.id}')">安排时间</button>
                            </div>
                        </div>
                    `;
                },
                emptyMessage: '暂无患者信息'
            });
        } else {
            const container = document.getElementById('patientListContainer');
            container.innerHTML = patientData.slice(0, 20).map((item, index) => {
                const { patient, schedule, dose, fractionDose, progress } = item;
                return `
                    <div class="info-card" style="padding: 15px;">
                        <h3 style="margin: 0 0 10px 0;">${patient.name} (${patient.id})</h3>
                        <div class="info-row">
                            <span class="info-label">状态:</span>
                            <span class="info-value"><span class="status-badge status-inprogress">${patient.status}</span></span>
                        </div>
                    </div>
                `;
            }).join('');
        }
    }, 100);
}

function editPatientPhone(patientId) {
    const patient = system.patients.find(p => p.id === patientId);
    if (!patient) return;
    
    const content = `
        <h2>更改电话号码 - ${patient.name}</h2>
        <form id="editPhoneForm">
            <div class="form-group">
                <label>当前手机号</label>
                <input type="tel" value="${patient.phone || ''}" disabled style="background: #f5f5f5;">
            </div>
            <div class="form-group">
                <label>新手机号</label>
                <input type="tel" id="newPhone" required pattern="[0-9]{11}" placeholder="请输入11位手机号" value="${patient.phone || ''}">
            </div>
            <button type="submit" class="btn-submit">保存</button>
        </form>
    `;
    system.showModal(content);
    
    document.getElementById('editPhoneForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const newPhone = document.getElementById('newPhone').value.trim();
        
        patient.phone = newPhone;
        system.quickSave(['patients']);
        
        try {
            const db = window.db;
            if (db && db.patients) {
                await db.patients.update(patientId, { phone: newPhone });
            }
        } catch (err) {
            console.error('更新手机号失败:', err);
        }
        
        showCoordinatorPatients();
    });
}

function schedulePatientTime(patientId) {
    const patient = system.patients.find(p => p.id === patientId);
    if (!patient) return;
    
    const today = new Date().toISOString().split('T')[0];
    
    let timeOptions = '';
    for (let hour = 8; hour <= 17; hour++) {
        for (let minute = 0; minute < 60; minute += 15) {
            const timeStr = `${hour.toString().padStart(2, '0')}:${minute.toString().padStart(2, '0')}`;
            const displayStr = `${hour.toString().padStart(2, '0')}:${minute.toString().padStart(2, '0')}`;
            const selected = patient.appointmentTime && patient.appointmentTime.includes(displayStr) ? 'selected' : '';
            timeOptions += `<option value="${timeStr}" ${selected}>${displayStr}</option>`;
        }
    }
    
    const content = `
        <h2>安排时间 - ${patient.name}</h2>
        <form id="scheduleTimeForm">
            <div class="form-group">
                <label>选择日期</label>
                <input type="date" id="appointmentDate" required value="${patient.appointmentDate || today}" min="${today}">
            </div>
            <div class="form-group">
                <label>选择时间段</label>
                <select id="appointmentTimeSelect" required>
                    <option value="">请选择时间</option>
                    ${timeOptions}
                </select>
            </div>
            <div class="form-group">
                <label>备注</label>
                <textarea id="appointmentNote" placeholder="可选备注信息">${patient.appointmentNote || ''}</textarea>
            </div>
            <div style="display: flex; gap: 10px;">
                <button type="submit" class="btn-submit" style="flex: 1; background: #4CAF50;">确认安排</button>
                <button type="button" class="btn-submit" style="flex: 1; background: #f44336;" onclick="clearPatientAppointment('${patientId}')">清除安排</button>
            </div>
        </form>
    `;
    system.showModal(content);
    
    document.getElementById('scheduleTimeForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const date = document.getElementById('appointmentDate').value;
        const time = document.getElementById('appointmentTimeSelect').value;
        const note = document.getElementById('appointmentNote').value;
        
        patient.appointmentDate = date;
        patient.appointmentTime = `${date} ${time}`;
        patient.appointmentNote = note;
        
        system.quickSave(['patients']);
        
        try {
            const db = window.db;
            if (db && db.patients) {
                await db.patients.update(patientId, { 
                    appointmentDate: date,
                    appointmentTime: patient.appointmentTime,
                    appointmentNote: note
                });
            }
        } catch (err) {
            console.error('更新预约时间失败:', err);
        }
        
        showCoordinatorPatients();
    });
}

async function clearPatientAppointment(patientId) {
    const patient = system.patients.find(p => p.id === patientId);
    if (!patient) return;
    
    patient.appointmentDate = '';
    patient.appointmentTime = '';
    patient.appointmentNote = '';
    
    system.quickSave(['patients']);
    
    try {
        const db = window.db;
        if (db && db.patients) {
            await db.patients.update(patientId, { 
                appointmentDate: '',
                appointmentTime: '',
                appointmentNote: ''
            });
        }
    } catch (err) {
        console.error('清除预约时间失败:', err);
    }
    
    showCoordinatorPatients();
}

async function showPatientContact() {
    if (system.patients.length === 0) {
        const content = `
            <h2>患者沟通</h2>
            <div class="alert alert-info">暂无患者信息</div>
        `;
        system.showModal(content);
        return;
    }

    let patientList = system.patients.map(p => `
        <div class="info-card">
            <h3>${p.name} (${p.id})</h3>
            <div class="info-row">
                <span class="info-label">联系电话:</span>
                <span class="info-value">${p.phone}</span>
            </div>
            <div class="info-row">
                <span class="info-label">诊断:</span>
                <span class="info-value">${p.diagnosis}</span>
            </div>
            <div class="info-row">
                <span class="info-label">状态:</span>
                <span class="info-value"><span class="status-badge status-${p.status === '治疗完成' ? 'completed' : 'inprogress'}">${p.status}</span></span>
            </div>
            <div style="display: flex; gap: 10px; margin-top: 10px;">
                <button class="action-btn" style="flex: 1; background: #2196F3;" onclick="sendMessageToPatientCoordinator('${p.id}')">发信息</button>
                <button class="action-btn" style="flex: 1;" onclick="recordCommunication('${p.id}')">记录沟通</button>
            </div>
        </div>
    `).join('');

    const content = `
        <h2>患者沟通</h2>
        <div>${patientList}</div>
    `;
    system.showModal(content);
}

function sendMessageToPatientCoordinator(patientId) {
    const patient = system.patients.find(p => p.id === patientId);
    if (!patient) return;
    
    const messages = system.communicationRecords.filter(c => c.patientId === patientId);
    
    let messagesHtml = '';
    if (messages.length > 0) {
        messagesHtml = messages.slice(-5).reverse().map(msg => `
            <div class="info-card" style="background: ${msg.sender === '协调员' ? '#e8f5e9' : msg.sender === '医生' ? '#e3f2fd' : '#f5f5f5'}; margin-bottom: 10px;">
                <div style="display: flex; justify-content: space-between; margin-bottom: 5px;">
                    <span style="font-weight: bold;">${msg.sender}</span>
                    <span style="color: #666; font-size: 12px;">${msg.creationDate || msg.created_at}</span>
                </div>
                <p style="margin: 5px 0;">${msg.content}</p>
            </div>
        `).join('');
    } else {
        messagesHtml = '<div class="alert alert-info">暂无消息记录</div>';
    }
    
    const content = `
        <h2>💬 发送信息 - ${patient.name}</h2>
        
        <div class="info-card" style="margin-bottom: 20px;">
            <h3>发送新消息</h3>
            <form id="coordinatorMessageForm">
                <div class="form-group">
                    <label>消息类型</label>
                    <select id="messageType">
                        <option value="治疗提醒">治疗提醒</option>
                        <option value="复诊通知">复诊通知</option>
                        <option value="注意事项">注意事项</option>
                        <option value="预约确认">预约确认</option>
                        <option value="其他">其他</option>
                    </select>
                </div>
                <div class="form-group">
                    <label>消息内容</label>
                    <textarea id="messageContent" required placeholder="输入要发送给患者的消息"></textarea>
                </div>
                <div style="display: flex; gap: 10px;">
                    <button type="submit" class="btn-submit" style="flex: 1; background: #4CAF50;">
                        📤 发送消息
                    </button>
                    <button type="button" onclick="sendVoiceMessageCoordinator('${patientId}')" class="btn-submit" style="flex: 1; background: #ff9800;">
                        🔊 语音通知
                    </button>
                </div>
            </form>
        </div>
        
        <div class="info-card">
            <h3>历史消息 (${messages.length}条)</h3>
            ${messagesHtml}
        </div>
    `;
    
    system.showModal(content);
    
    document.getElementById('coordinatorMessageForm').addEventListener('submit', (e) => {
        e.preventDefault();
        
        const message = {
            id: system.generateId('MSG'),
            patientId: patientId,
            type: document.getElementById('messageType').value,
            content: document.getElementById('messageContent').value,
            sender: '协调员',
            status: '已发送',
            creationDate: new Date().toISOString().split('T')[0],
            created_at: new Date().toISOString()
        };
        
        system.communicationRecords.push(message);
        system.quickSave(['communicationRecords']);
        
        alert(`消息已发送给患者 ${patient.name}\n手机号：${patient.phone}`);
        sendMessageToPatientCoordinator(patientId);
    });
}

function sendVoiceMessageCoordinator(patientId) {
    const patient = system.patients.find(p => p.id === patientId);
    if (!patient) return;
    
    const content = `
        <h2>🔊 语音通知 - ${patient.name}</h2>
        <div class="info-card">
            <div class="form-group">
                <label>通知内容</label>
                <textarea id="voiceText" rows="4" placeholder="输入要朗读的内容">${patient.name}患者，您好，请到放疗科报到</textarea>
            </div>
            <button class="btn-submit" style="background: #ff9800;" onclick="playVoiceNotification(document.getElementById('voiceText').value)">🔊 播放语音</button>
        </div>
    `;
    system.showModal(content);
}

function recordCommunication(patientId) {
    const patient = system.patients.find(p => p.id === patientId);
    
    const content = `
        <h2>记录沟通 - ${patient.name}</h2>
        <form id="communicationForm">
            <div class="form-group">
                <label>沟通日期</label>
                <input type="date" id="commDate" required value="${new Date().toISOString().split('T')[0]}">
            </div>
            <div class="form-group">
                <label>沟通方式</label>
                <select id="commMethod" required>
                    <option value="phone">电话</option>
                    <option value="visit">面谈</option>
                    <option value="message">短信</option>
                    <option value="wechat">微信</option>
                </select>
            </div>
            <div class="form-group">
                <label>沟通内容</label>
                <textarea id="commContent" required placeholder="记录沟通的具体内容"></textarea>
            </div>
            <div class="form-group">
                <label>患者反馈</label>
                <textarea id="patientFeedback" placeholder="记录患者的反馈意见"></textarea>
            </div>
            <div class="form-group">
                <label>后续跟进</label>
                <textarea id="followUp" placeholder="需要后续跟进的事项"></textarea>
            </div>
            <button type="submit" class="btn-submit">保存记录</button>
        </form>
    `;
    system.showModal(content);

    document.getElementById('communicationForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const comm = {
            id: system.generateId('C'),
            patientId: patientId,
            communicationDate: document.getElementById('commDate').value,
            method: document.getElementById('commMethod').value,
            content: document.getElementById('commContent').value,
            patientFeedback: document.getElementById('patientFeedback').value,
            followUp: document.getElementById('followUp').value,
            coordinator: '协调员',
            creationDate: new Date().toISOString().split('T')[0]
        };
        system.communicationRecords.push(comm);
        system.quickSave(['communicationRecords']);
        system.closeModal();
        showPatientContact();
    });
}

function showCommunicationHistory() {
    if (system.communicationRecords.length === 0) {
        const content = `
            <h2>沟通记录</h2>
            <div class="alert alert-info">暂无沟通记录</div>
        `;
        system.showModal(content);
        return;
    }

    let recordsHtml = system.communicationRecords.map(record => {
        const patient = system.patients.find(p => p.id === record.patientId);
        return `
            <div class="info-card">
                <h3>${patient.name} - ${record.communicationDate}</h3>
                <div class="info-row">
                    <span class="info-label">沟通方式:</span>
                    <span class="info-value">${record.method}</span>
                </div>
                <div class="info-row">
                    <span class="info-label">沟通内容:</span>
                    <span class="info-value">${record.content}</span>
                </div>
                <div class="info-row">
                    <span class="info-label">患者反馈:</span>
                    <span class="info-value">${record.patientFeedback || '无'}</span>
                </div>
                <div class="info-row">
                    <span class="info-label">后续跟进:</span>
                    <span class="info-value">${record.followUp || '无'}</span>
                </div>
            </div>
        `;
    }).join('');

    const content = `
        <h2>沟通记录</h2>
        <div>${recordsHtml}</div>
    `;
    system.showModal(content);
}

async function showPatientCare() {
    if (system.patients.length === 0) {
        const content = `
            <h2>患者护理</h2>
            <div class="alert alert-info">暂无患者信息</div>
        `;
        system.showModal(content);
        return;
    }

    let patientList = system.patients.map(p => `
        <div class="info-card">
            <h3>${p.name} (${p.id})</h3>
            <div class="info-row">
                <span class="info-label">诊断:</span>
                <span class="info-value">${p.diagnosis}</span>
            </div>
            <div class="info-row">
                <span class="info-label">状态:</span>
                <span class="info-value"><span class="status-badge status-${p.status === '治疗完成' ? 'completed' : 'inprogress'}">${p.status}</span></span>
            </div>
            <button class="action-btn" onclick="recordCare('${p.id}')">记录护理</button>
        </div>
    `).join('');

    const content = `
        <h2>患者护理</h2>
        <div>${patientList}</div>
    `;
    system.showModal(content);
}

function recordCare(patientId) {
    const patient = system.patients.find(p => p.id === patientId);
    
    const content = `
        <h2>记录护理 - ${patient.name}</h2>
        <form id="careForm">
            <div class="form-group">
                <label>护理日期</label>
                <input type="date" id="careDate" required value="${new Date().toISOString().split('T')[0]}">
            </div>
            <div class="form-group">
                <label>护理内容</label>
                <textarea id="careContent" required placeholder="记录护理的具体内容"></textarea>
            </div>
            <div class="form-group">
                <label>患者状况</label>
                <textarea id="patientCondition" placeholder="记录患者的身体状况"></textarea>
            </div>
            <div class="form-group">
                <label>注意事项</label>
                <textarea id="careNotes" placeholder="需要注意的事项"></textarea>
            </div>
            <button type="submit" class="btn-submit">保存记录</button>
        </form>
    `;
    system.showModal(content);

    document.getElementById('careForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const care = {
            id: system.generateId('N'),
            patientId: patientId,
            careDate: document.getElementById('careDate').value,
            content: document.getElementById('careContent').value,
            patientCondition: document.getElementById('patientCondition').value,
            careNotes: document.getElementById('careNotes').value,
            nurse: '护士',
            creationDate: new Date().toISOString().split('T')[0]
        };
        if (!system.careRecords) system.careRecords = [];
        system.careRecords.push(care);
        localStorage.setItem('radiotherapy_careRecords', JSON.stringify(system.careRecords));
        system.closeModal();
        showPatientCare();
    });
}

function showNursePatientFlow(patientId) {
    const patient = system.patients.find(p => p.id === patientId);
    if (!patient) return;
    
    const schedule = system.schedules.find(s => s.patientId === patientId);
    const plan = system.plans.find(pl => pl.patientId === patientId);
    
    let targetArea = patient.targetArea;
    if (typeof targetArea === 'string') {
        try { targetArea = JSON.parse(targetArea); } catch(e) { targetArea = null; }
    }
    
    const flowSteps = [
        { name: '登记患者', step: 1, status: 'done' },
        { name: '画靶区', step: 2, status: patient.status === '待靶区' ? 'current' : (patient.status !== '待靶区' ? 'done' : 'pending') },
        { name: '制做计划', step: 3, status: patient.status === '待计划' ? 'current' : (['待审批', '已批准', '待确认', '待排程', '待治疗', '治疗中', '治疗完成'].includes(patient.status) ? 'done' : 'pending') },
        { name: '审批计划', step: 4, status: patient.status === '待审批' ? 'current' : (['已批准', '待确认', '待排程', '待治疗', '治疗中', '治疗完成'].includes(patient.status) ? 'done' : 'pending') },
        { name: '确认计划', step: 5, status: patient.status === '待确认' ? 'current' : (['待排程', '待治疗', '治疗中', '治疗完成'].includes(patient.status) ? 'done' : 'pending') },
        { name: '创建排程', step: 6, status: patient.status === '待排程' ? 'current' : (['待治疗', '治疗中', '治疗完成'].includes(patient.status) ? 'done' : 'pending') },
        { name: '🌸 后装治疗', step: 7, status: ['待治疗', '治疗中'].includes(patient.status) ? 'current' : (patient.status === '治疗完成' ? 'done' : 'pending') }
    ];
    
    const flowHTML = flowSteps.map((step, index) => {
        const isDone = step.status === 'done';
        const isCurrent = step.status === 'current';
        const bgColor = isDone ? '#4CAF50' : (isCurrent ? '#e91e63' : '#e0e0e0');
        const textColor = isDone || isCurrent ? 'white' : '#999';
        
        return `
            <div style="display: flex; align-items: center;">
                <div style="width: 28px; height: 28px; border-radius: 50%; background: ${bgColor}; color: ${textColor}; display: flex; align-items: center; justify-content: center; font-size: 12px; font-weight: bold;">
                    ${isDone ? '✓' : step.step}
                </div>
                <span style="margin-left: 8px; font-size: 13px; color: ${isCurrent ? '#e91e63' : (isDone ? '#4CAF50' : '#999')}; font-weight: ${isCurrent ? 'bold' : 'normal'};">
                    ${step.name}
                </span>
            </div>
            ${index < flowSteps.length - 1 ? `<div style="width: 2px; height: 20px; background: ${isDone ? '#4CAF50' : '#e0e0e0'}; margin-left: 13px;"></div>` : ''}
        `;
    }).join('');
    
    let currentStepInfo = '';
    if (patient.status === '待靶区') {
        currentStepInfo = '<p style="color: #ff9800;">⏳ 等待医生画靶区...</p>';
    } else if (patient.status === '待计划') {
        currentStepInfo = '<p style="color: #ff9800;">⏳ 等待物理师制作计划...</p>';
    } else if (patient.status === '待审批') {
        currentStepInfo = '<p style="color: #ff9800;">⏳ 等待医生审批计划...</p>';
    } else if (patient.status === '待确认') {
        currentStepInfo = '<p style="color: #ff9800;">⏳ 等待物理师确认计划...</p>';
    } else if (patient.status === '待排程') {
        currentStepInfo = '<p style="color: #ff9800;">⏳ 等待物理师创建排程...</p>';
    }
    
    const content = `
        <h2>🌸 后装治疗流程进度</h2>
        
        <div class="info-card" style="border-left: 4px solid #e91e63;">
            <h3>患者信息</h3>
            <div class="info-row">
                <span class="info-label">姓名:</span>
                <span class="info-value">${patient.name}</span>
            </div>
            <div class="info-row">
                <span class="info-label">患者ID:</span>
                <span class="info-value">${patient.id}</span>
            </div>
            <div class="info-row">
                <span class="info-label">当前状态:</span>
                <span class="info-value"><span class="status-badge status-pending">${patient.status}</span></span>
            </div>
            <div class="info-row">
                <span class="info-label">治疗方式:</span>
                <span class="info-value" style="color: #e91e63; font-weight: bold;">后装治疗</span>
            </div>
        </div>
        
        <div class="info-card" style="background: linear-gradient(135deg, #fce4ec, #f8bbd9);">
            <h3>📋 治疗流程</h3>
            <div style="display: flex; flex-direction: column; padding: 10px 0;">
                ${flowHTML}
            </div>
            ${currentStepInfo}
        </div>
        
        ${targetArea ? `
        <div class="info-card">
            <h3>🎯 靶区信息</h3>
            <div class="info-row">
                <span class="info-label">靶区位置:</span>
                <span class="info-value">${targetArea.bodyPart || '-'}</span>
            </div>
            <div class="info-row">
                <span class="info-label">处方剂量:</span>
                <span class="info-value">${targetArea.prescribedDose || '-'} Gy</span>
            </div>
            <div class="info-row">
                <span class="info-label">分割次数:</span>
                <span class="info-value">${targetArea.fractionCount || '-'} 次</span>
            </div>
        </div>
        ` : ''}
        
        ${plan ? `
        <div class="info-card">
            <h3>📄 计划信息</h3>
            <div class="info-row">
                <span class="info-label">计划名称:</span>
                <span class="info-value">${plan.name || '-'}</span>
            </div>
            <div class="info-row">
                <span class="info-label">计划状态:</span>
                <span class="info-value">${plan.status || '-'}</span>
            </div>
        </div>
        ` : ''}
    `;
    
    system.showModal(content);
}

function showNurseAfterloadingDetail(patientId) {
    const patient = system.patients.find(p => p.id === patientId);
    if (!patient) return;
    
    const schedule = system.schedules.find(s => s.patientId === patientId || s.patientid === patientId);
    const plan = system.plans.find(pl => pl.patientId === patientId);
    const treatmentRecords = system.treatmentRecords.filter(tr => tr.patientId === patientId);
    
    let targetArea = patient.targetArea;
    if (typeof targetArea === 'string') {
        try { targetArea = JSON.parse(targetArea); } catch(e) { targetArea = null; }
    }
    
    let recordsHTML = '';
    if (treatmentRecords.length > 0) {
        recordsHTML = treatmentRecords.slice(-5).reverse().map((record, index) => `
            <tr style="border-bottom: 1px solid #eee;">
                <td style="padding: 8px;">${record.fractionNumber || (treatmentRecords.length - index)}</td>
                <td style="padding: 8px;">${record.treatmentDate || '-'}</td>
                <td style="padding: 8px;">${record.treatmentTime || '-'}</td>
                <td style="padding: 8px;">${record.dose || '-'} Gy</td>
            </tr>
        `).join('');
    }
    
    const content = `
        <h2>🌸 后装治疗患者详情</h2>
        
        <div class="info-card" style="border-left: 4px solid #e91e63;">
            <h3>患者信息</h3>
            <div class="info-row">
                <span class="info-label">姓名:</span>
                <span class="info-value">${patient.name}</span>
            </div>
            <div class="info-row">
                <span class="info-label">患者ID:</span>
                <span class="info-value">${patient.id}</span>
            </div>
            <div class="info-row">
                <span class="info-label">性别:</span>
                <span class="info-value">${patient.gender || '未设置'}</span>
            </div>
            <div class="info-row">
                <span class="info-label">年龄:</span>
                <span class="info-value">${patient.age || '未设置'} 岁</span>
            </div>
            <div class="info-row">
                <span class="info-label">诊断:</span>
                <span class="info-value">${patient.diagnosis || '未设置'}</span>
            </div>
            <div class="info-row">
                <span class="info-label">治疗方式:</span>
                <span class="info-value" style="color: #e91e63; font-weight: bold;">后装治疗</span>
            </div>
            <div class="info-row">
                <span class="info-label">状态:</span>
                <span class="info-value"><span class="status-badge status-${patient.status === '治疗中' ? 'inprogress' : 'pending'}">${patient.status}</span></span>
            </div>
        </div>
        
        <div class="info-card">
            <h3>治疗计划</h3>
            <div class="info-row">
                <span class="info-label">处方剂量:</span>
                <span class="info-value">${targetArea?.prescribedDose || plan?.prescribedDose || '-'} Gy</span>
            </div>
            <div class="info-row">
                <span class="info-label">分割次数:</span>
                <span class="info-value">${targetArea?.fractionCount || plan?.fractions || '-'} 次</span>
            </div>
            ${schedule ? `
            <div class="info-row">
                <span class="info-label">治疗进度:</span>
                <span class="info-value" style="color: #4CAF50; font-weight: bold;">${schedule.completedFractions || 0} / ${schedule.totalFractions || 0} 次</span>
            </div>
            <div style="margin-top: 10px;">
                <div style="background: #e0e0e0; border-radius: 10px; height: 20px; overflow: hidden;">
                    <div style="background: linear-gradient(90deg, #e91e63, #f48fb1); height: 100%; width: ${schedule.totalFractions > 0 ? Math.round((schedule.completedFractions / schedule.totalFractions) * 100) : 0}%; border-radius: 10px;"></div>
                </div>
                <p style="text-align: center; margin-top: 5px; color: #666; font-size: 12px;">
                    完成度: ${schedule.totalFractions > 0 ? Math.round((schedule.completedFractions / schedule.totalFractions) * 100) : 0}%
                </p>
            </div>
            ` : '<p style="color: #666;">暂无排程信息</p>'}
        </div>
        
        <div class="info-card">
            <h3>📋 治疗记录 (最近5次)</h3>
            ${treatmentRecords.length > 0 ? `
                <table style="width: 100%; border-collapse: collapse;">
                    <thead>
                        <tr style="background: #f5f5f5;">
                            <th style="padding: 10px; text-align: left;">次数</th>
                            <th style="padding: 10px; text-align: left;">日期</th>
                            <th style="padding: 10px; text-align: left;">时间</th>
                            <th style="padding: 10px; text-align: left;">剂量</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${recordsHTML}
                    </tbody>
                </table>
            ` : '<p style="color: #666;">暂无治疗记录</p>'}
        </div>
        
        <div class="info-card" style="background: linear-gradient(135deg, #fce4ec, #f8bbd9);">
            <h3>✅ 治疗确认</h3>
            ${schedule ? (schedule.completedFractions < schedule.totalFractions ? `
                <div class="info-row">
                    <span class="info-label">当前进度:</span>
                    <span class="info-value" style="font-weight: bold;">第 ${(schedule.completedFractions || 0) + 1} 次 / 共 ${schedule.totalFractions} 次</span>
                </div>
                <div class="form-group">
                    <label>本次剂量 (Gy)</label>
                    <input type="number" id="treatmentDose" value="${targetArea?.prescribedDose ? (targetArea.prescribedDose / (targetArea.fractionCount || 1)).toFixed(2) : '2.00'}" step="0.01" min="0" style="width: 100%; padding: 8px; border: 1px solid #ddd; border-radius: 4px;">
                </div>
                <div class="form-group">
                    <label>备注</label>
                    <input type="text" id="treatmentNote" placeholder="可选备注" style="width: 100%; padding: 8px; border: 1px solid #ddd; border-radius: 4px;">
                </div>
                <button class="btn-submit" style="background: #e91e63; width: 100%; padding: 12px; font-size: 16px;" onclick="confirmNurseTreatment('${patientId}')">
                    ✓ 确认本次治疗完成
                </button>
            ` : `
                <p style="color: #4CAF50; font-weight: bold; text-align: center;">🎉 该患者已完成全部治疗</p>
            `) : `
                <p style="color: #e91e63; margin-bottom: 10px;">⚠️ 该患者暂无排程信息</p>
                <p style="color: #666; font-size: 13px;">请联系物理师在排程管理中为此患者创建排程，或使用下方的"无排程治疗确认"按钮。</p>
                <div class="form-group" style="margin-top: 15px;">
                    <label>本次剂量 (Gy)</label>
                    <input type="number" id="treatmentDoseNoSchedule" value="${targetArea?.prescribedDose ? (targetArea.prescribedDose / (targetArea.fractionCount || 1)).toFixed(2) : '2.00'}" step="0.01" min="0" style="width: 100%; padding: 8px; border: 1px solid #ddd; border-radius: 4px;">
                </div>
                <div class="form-group">
                    <label>备注</label>
                    <input type="text" id="treatmentNoteNoSchedule" placeholder="可选备注" style="width: 100%; padding: 8px; border: 1px solid #ddd; border-radius: 4px;">
                </div>
                <button class="btn-submit" style="background: #ff9800; width: 100%; padding: 12px; font-size: 16px;" onclick="confirmNurseTreatmentNoSchedule('${patientId}')">
                    ✓ 无排程治疗确认
                </button>
            `}
        </div>
        
        <div class="info-card">
            <h3>📝 护理记录</h3>
            <div class="form-group">
                <label>护理备注</label>
                <textarea id="nursingNote" rows="3" style="width: 100%; padding: 10px; border: 1px solid #ddd; border-radius: 4px;" placeholder="记录患者护理情况..."></textarea>
            </div>
            <button class="btn-submit" style="background: #9c27b0;" onclick="saveNursingNote('${patientId}')">保存护理记录</button>
        </div>
    `;
    
    system.showModal(content);
}

async function confirmNurseTreatment(patientId) {
    const patient = system.patients.find(p => p.id === patientId);
    const schedule = system.schedules.find(s => s.patientId === patientId);
    const plan = system.plans.find(pl => pl.patientId === patientId);
    
    if (!patient || !schedule) {
        alert('患者或排程信息不存在');
        return;
    }
    
    const dose = parseFloat(document.getElementById('treatmentDose').value) || 0;
    const note = document.getElementById('treatmentNote').value || '';
    
    if (dose <= 0) {
        alert('请输入有效的剂量');
        return;
    }
    
    schedule.completedFractions = (schedule.completedFractions || 0) + 1;
    
    if (schedule.completedFractions >= schedule.totalFractions) {
        schedule.status = '已完成';
        patient.status = '治疗完成';
    }
    
    const record = {
        id: system.generateId('TR'),
        patientId: patientId,
        planId: plan?.id || '',
        scheduleId: schedule.id,
        fractionNumber: schedule.completedFractions,
        treatmentDate: new Date().toISOString().split('T')[0],
        treatmentTime: new Date().toTimeString().split(' ')[0],
        dose: dose,
        note: note,
        technician: '护士',
        created_at: new Date().toISOString()
    };
    
    system.treatmentRecords.push(record);
    
    localStorage.setItem('radiotherapy_treatmentRecords', JSON.stringify(system.treatmentRecords));
    localStorage.setItem('radiotherapy_schedules', JSON.stringify(system.schedules));
    localStorage.setItem('radiotherapy_patients', JSON.stringify(system.patients));
    
    const db = window.db;
    if (db && db.treatments) {
        try {
            await db.treatments.create({
                id: record.id,
                patientid: record.patientId,
                planid: record.planId,
                scheduleid: record.scheduleId,
                fractionnumber: record.fractionNumber,
                treatmentdate: record.treatmentDate,
                treatmenttime: record.treatmentTime,
                dose: record.dose,
                note: record.note,
                technician: record.technician,
                created_at: record.created_at
            });
        } catch (err) {
            console.error('保存治疗记录到云端失败:', err);
        }
    }
    
    if (db && db.schedules) {
        try {
            const existingSchedule = await db.schedules.getById(schedule.id);
            if (existingSchedule) {
                await db.schedules.update(schedule.id, {
                    completedfractions: schedule.completedFractions,
                    status: schedule.status
                });
            } else {
                await db.schedules.create({
                    id: schedule.id,
                    patientId: schedule.patientId,
                    planId: schedule.planId,
                    status: schedule.status,
                    startDate: schedule.startDate,
                    totalFractions: schedule.totalFractions,
                    completedFractions: schedule.completedFractions,
                    creationDate: schedule.creationDate,
                    created_at: schedule.created_at
                });
            }
        } catch (err) {
            console.error('更新排程到云端失败:', err);
        }
    }
    
    if (db && db.patients) {
        try {
            await db.patients.update(patient.id, {
                status: patient.status
            });
        } catch (err) {
            console.error('更新患者状态到云端失败:', err);
        }
    }
    
    system.closeModal();
}

async function confirmNurseTreatmentNoSchedule(patientId) {
    const patient = system.patients.find(p => p.id === patientId);
    const plan = system.plans.find(pl => pl.patientId === patientId);
    
    if (!patient) {
        alert('患者不存在');
        return;
    }
    
    const dose = parseFloat(document.getElementById('treatmentDoseNoSchedule').value) || 0;
    const note = document.getElementById('treatmentNoteNoSchedule').value || '';
    
    if (dose <= 0) {
        alert('请输入有效的剂量');
        return;
    }
    
    const existingRecords = system.treatmentRecords.filter(tr => tr.patientId === patientId);
    const fractionNumber = existingRecords.length + 1;
    
    const record = {
        id: system.generateId('TR'),
        patientId: patientId,
        planId: plan?.id || '',
        scheduleId: '',
        fractionNumber: fractionNumber,
        treatmentDate: new Date().toISOString().split('T')[0],
        treatmentTime: new Date().toTimeString().split(' ')[0],
        dose: dose,
        note: note,
        technician: '护士',
        created_at: new Date().toISOString()
    };
    
    system.treatmentRecords.push(record);
    
    patient.status = '治疗中';
    
    localStorage.setItem('radiotherapy_treatmentRecords', JSON.stringify(system.treatmentRecords));
    localStorage.setItem('radiotherapy_patients', JSON.stringify(system.patients));
    
    const db = window.db;
    if (db && db.treatments) {
        try {
            await db.treatments.create({
                id: record.id,
                patientid: record.patientId,
                planid: record.planId,
                scheduleid: record.scheduleId,
                fractionnumber: record.fractionNumber,
                treatmentdate: record.treatmentDate,
                treatmenttime: record.treatmentTime,
                dose: record.dose,
                note: record.note,
                technician: record.technician,
                created_at: record.created_at
            });
        } catch (err) {
            console.error('保存治疗记录到云端失败:', err);
        }
    }
    
    if (db && db.patients) {
        try {
            await db.patients.update(patient.id, { status: patient.status });
        } catch (err) {
            console.error('更新患者状态到云端失败:', err);
        }
    }
    
    system.closeModal();
}

function saveNursingNote(patientId) {
    const note = document.getElementById('nursingNote').value;
    if (!note.trim()) {
        alert('请输入护理备注');
        return;
    }
    
    const patient = system.patients.find(p => p.id === patientId);
    if (!patient) return;
    
    if (!patient.nursingNotes) {
        patient.nursingNotes = [];
    }
    
    patient.nursingNotes.push({
        date: new Date().toISOString(),
        note: note,
        nurse: '护士'
    });
    
    localStorage.setItem('radiotherapy_patients', JSON.stringify(system.patients));
    
    showNurseAfterloadingDetail(patientId);
}

async function showTreatmentAssist() {
    const patientsInTreatment = system.patients.filter(p => 
        p.status === '治疗中' || p.status === '待治疗'
    );
    
    if (patientsInTreatment.length === 0) {
        const content = `
            <h2>协助治疗</h2>
            <div class="alert alert-info">暂无需要协助治疗的患者</div>
        `;
        system.showModal(content);
        return;
    }

    let patientList = patientsInTreatment.map(p => `
        <div class="info-card">
            <h3>${p.name} (${p.id})</h3>
            <div class="info-row">
                <span class="info-label">诊断:</span>
                <span class="info-value">${p.diagnosis}</span>
            </div>
            <div class="info-row">
                <span class="info-label">状态:</span>
                <span class="info-value"><span class="status-badge status-inprogress">${p.status}</span></span>
            </div>
            <button class="action-btn" onclick="assistTreatment('${p.id}')">协助治疗</button>
        </div>
    `).join('');

    const content = `
        <h2>协助治疗</h2>
        <div>${patientList}</div>
    `;
    system.showModal(content);
}

function assistTreatment(patientId) {
    const patient = system.patients.find(p => p.id === patientId);
    
    const content = `
        <h2>协助治疗 - ${patient.name}</h2>
        <form id="assistForm">
            <div class="form-group">
                <label>协助日期</label>
                <input type="date" id="assistDate" required value="${new Date().toISOString().split('T')[0]}">
            </div>
            <div class="form-group">
                <label>协助内容</label>
                <textarea id="assistContent" required placeholder="记录协助的具体内容"></textarea>
            </div>
            <div class="form-group">
                <label>患者反应</label>
                <textarea id="patientReaction" placeholder="记录患者的治疗反应"></textarea>
            </div>
            <button type="submit" class="btn-submit">保存记录</button>
        </form>
    `;
    system.showModal(content);

    document.getElementById('assistForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const assist = {
            id: system.generateId('A'),
            patientId: patientId,
            assistDate: document.getElementById('assistDate').value,
            content: document.getElementById('assistContent').value,
            patientReaction: document.getElementById('patientReaction').value,
            nurse: '护士',
            creationDate: new Date().toISOString().split('T')[0]
        };
        if (!system.assistRecords) system.assistRecords = [];
        system.assistRecords.push(assist);
        localStorage.setItem('radiotherapy_assistRecords', JSON.stringify(system.assistRecords));
        system.closeModal();
        showTreatmentAssist();
    });
}

function showNurseStatistics() {
    const patients = system.patients;
    const schedules = system.schedules;
    const treatmentRecords = system.treatmentRecords || [];
    const assistRecords = system.assistRecords || [];
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();
    
    const afterloadingPatients = patients.filter(p => {
        let ta = p.targetArea;
        if (typeof ta === 'string') {
            try { ta = JSON.parse(ta); } catch(e) { return false; }
        }
        return ta && ta.treatmentMethod === '后装';
    });
    
    const afterloadingTreatments = treatmentRecords.filter(tr => {
        const patient = patients.find(p => p.id === tr.patientId);
        if (!patient) return false;
        let ta = patient.targetArea;
        if (typeof ta === 'string') {
            try { ta = JSON.parse(ta); } catch(e) { return false; }
        }
        return ta && ta.treatmentMethod === '后装';
    });
    
    const monthlyTreatments = afterloadingTreatments.filter(tr => {
        if (!tr.treatmentDate) return false;
        const date = new Date(tr.treatmentDate);
        return date.getFullYear() === currentYear && date.getMonth() === currentMonth;
    });
    
    const yearlyTreatments = afterloadingTreatments.filter(tr => {
        if (!tr.treatmentDate) return false;
        const date = new Date(tr.treatmentDate);
        return date.getFullYear() === currentYear;
    });
    
    const monthlyAssists = assistRecords.filter(ar => {
        if (!ar.assistDate) return false;
        const date = new Date(ar.assistDate);
        return date.getFullYear() === currentYear && date.getMonth() === currentMonth;
    });
    
    const yearlyAssists = assistRecords.filter(ar => {
        if (!ar.assistDate) return false;
        const date = new Date(ar.assistDate);
        return date.getFullYear() === currentYear;
    });
    
    const completedPatients = afterloadingPatients.filter(p => p.status === '治疗完成');
    const inProgressPatients = afterloadingPatients.filter(p => p.status === '治疗中');
    
    const patientStatusStats = {
        '治疗完成': completedPatients.length,
        '治疗中': inProgressPatients.length,
        '待治疗': afterloadingPatients.filter(p => p.status === '待治疗').length
    };
    
    const maxStatusCount = Math.max(...Object.values(patientStatusStats), 1);
    let statusHTML = Object.entries(patientStatusStats)
        .filter(([_, count]) => count > 0)
        .map(([status, count]) => `
            <div style="margin-bottom: 8px;">
                <div style="display: flex; justify-content: space-between; margin-bottom: 2px;">
                    <span style="font-size: 12px;">${status}</span>
                    <span style="font-size: 12px; font-weight: bold;">${count}人</span>
                </div>
                <div style="background: #e0e0e0; border-radius: 4px; height: 16px; overflow: hidden;">
                    <div style="background: linear-gradient(90deg, #E91E63, #F48FB1); height: 100%; width: ${(count/maxStatusCount)*100}%; border-radius: 4px;"></div>
                </div>
            </div>
        `).join('');
    
    const monthlyTreatmentList = monthlyTreatments.map(tr => {
        const patient = patients.find(p => p.id === tr.patientId);
        if (!patient) return '';
        return `
            <tr style="border-bottom: 1px solid #eee;">
                <td style="padding: 8px;">${patient.name}</td>
                <td style="padding: 8px;">${tr.fractionNumber || '-'}</td>
                <td style="padding: 8px;">${tr.treatmentDate || '-'}</td>
                <td style="padding: 8px;">${tr.notes || '-'}</td>
            </tr>
        `;
    }).join('');
    
    const content = `
        <style>
            .stats-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 15px; margin-bottom: 20px; }
            @media (max-width: 600px) { .stats-grid { grid-template-columns: 1fr; } }
            .export-btn { padding: 8px 16px; margin: 5px; border: none; border-radius: 6px; cursor: pointer; font-size: 13px; transition: all 0.2s; }
            .export-btn:hover { transform: translateY(-2px); box-shadow: 0 2px 8px rgba(0,0,0,0.2); }
        </style>
        <h2>📊 护士工作统计</h2>
        
        <div class="info-card" style="margin-bottom: 20px; background: #f5f5f5;">
            <h3 style="margin-bottom: 10px;">📤 导出统计报告</h3>
            <div style="display: flex; flex-wrap: nowrap; gap: 8px; overflow-x: auto;">
                <button class="export-btn" style="background: #4CAF50; color: white; white-space: nowrap;" onclick="exportNurseToExcel()">
                    📊 导出Excel
                </button>
                <button class="export-btn" style="background: #f44336; color: white; white-space: nowrap;" onclick="exportNurseToPDF()">
                    📄 导出PDF
                </button>
                <button class="export-btn" style="background: #2196F3; color: white; white-space: nowrap;" onclick="exportNurseToText()">
                    📝 导出文本
                </button>
                <button class="export-btn" style="background: #9C27B0; color: white; white-space: nowrap;" onclick="exportNurseToImage()">
                    🖼️ 保存到相册
                </button>
            </div>
        </div>
        
        <div class="stats-grid">
            <div class="info-card" style="text-align: center; background: linear-gradient(135deg, #fce4ec, #f8bbd9);">
                <h3 style="color: #c2185b; margin-bottom: 10px;">后装患者</h3>
                <p style="font-size: 48px; font-weight: bold; color: #c2185b; margin: 0;">${afterloadingPatients.length}</p>
                <p style="color: #666; font-size: 12px; margin-top: 5px;">累计管理</p>
            </div>
            <div class="info-card" style="text-align: center; background: linear-gradient(135deg, #e8f5e9, #c8e6c9);">
                <h3 style="color: #2e7d32; margin-bottom: 10px;">治疗次数</h3>
                <p style="font-size: 48px; font-weight: bold; color: #2e7d32; margin: 0;">${afterloadingTreatments.length}</p>
                <p style="color: #666; font-size: 12px; margin-top: 5px;">累计执行</p>
            </div>
        </div>
        
        <div class="stats-grid">
            <div class="info-card" style="text-align: center; background: linear-gradient(135deg, #e3f2fd, #bbdefb);">
                <h3 style="color: #1565c0; margin-bottom: 10px;">本月治疗</h3>
                <p style="font-size: 36px; font-weight: bold; color: #1565c0; margin: 0;">${monthlyTreatments.length}</p>
                <p style="color: #666; font-size: 12px; margin-top: 5px;">${currentYear}年${currentMonth + 1}月</p>
            </div>
            <div class="info-card" style="text-align: center; background: linear-gradient(135deg, #fff3e0, #ffe0b2);">
                <h3 style="color: #e65100; margin-bottom: 10px;">本年治疗</h3>
                <p style="font-size: 36px; font-weight: bold; color: #e65100; margin: 0;">${yearlyTreatments.length}</p>
                <p style="color: #666; font-size: 12px; margin-top: 5px;">${currentYear}年</p>
            </div>
        </div>
        
        <div class="stats-grid">
            <div class="info-card" style="text-align: center; background: linear-gradient(135deg, #f3e5f5, #e1bee7);">
                <h3 style="color: #7b1fa2; margin-bottom: 10px;">本月协助</h3>
                <p style="font-size: 36px; font-weight: bold; color: #7b1fa2; margin: 0;">${monthlyAssists.length}</p>
                <p style="color: #666; font-size: 12px; margin-top: 5px;">${currentYear}年${currentMonth + 1}月</p>
            </div>
            <div class="info-card" style="text-align: center; background: linear-gradient(135deg, #e0f2f1, #b2dfdb);">
                <h3 style="color: #00695c; margin-bottom: 10px;">本年协助</h3>
                <p style="font-size: 36px; font-weight: bold; color: #00695c; margin: 0;">${yearlyAssists.length}</p>
                <p style="color: #666; font-size: 12px; margin-top: 5px;">${currentYear}年</p>
            </div>
        </div>
        
        <div class="info-card" style="margin-bottom: 20px;">
            <h3>👥 后装患者状态分布</h3>
            ${statusHTML || '<p style="color: #666;">暂无数据</p>'}
        </div>
        
        <div class="info-card">
            <h3>📋 ${currentYear}年${currentMonth + 1}月治疗记录 (${monthlyTreatments.length}次)</h3>
            <div style="overflow-x: auto;">
                <table style="width: 100%; border-collapse: collapse;">
                    <thead>
                        <tr style="background: #f5f5f5;">
                            <th style="padding: 10px; text-align: left;">姓名</th>
                            <th style="padding: 10px; text-align: left;">治疗次数</th>
                            <th style="padding: 10px; text-align: left;">治疗日期</th>
                            <th style="padding: 10px; text-align: left;">备注</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${monthlyTreatmentList || '<tr><td colspan="4" style="text-align: center; padding: 20px; color: #666;">本月暂无数据</td></tr>'}
                    </tbody>
                </table>
            </div>
        </div>
    `;
    system.showModal(content);
}

function exportNurseToExcel() {
    const patients = system.patients;
    const treatmentRecords = system.treatmentRecords || [];
    const assistRecords = system.assistRecords || [];
    const nurseName = system.currentUser ? system.currentUser.username : '护士';
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();
    
    const afterloadingPatients = patients.filter(p => {
        let ta = p.targetArea;
        if (typeof ta === 'string') {
            try { ta = JSON.parse(ta); } catch(e) { return false; }
        }
        return ta && ta.treatmentMethod === '后装';
    });
    
    const afterloadingTreatments = treatmentRecords.filter(tr => {
        const patient = patients.find(p => p.id === tr.patientId);
        if (!patient) return false;
        let ta = patient.targetArea;
        if (typeof ta === 'string') {
            try { ta = JSON.parse(ta); } catch(e) { return false; }
        }
        return ta && ta.treatmentMethod === '后装';
    });
    
    let csv = '\uFEFF护士工作统计报告\n';
    csv += `护士姓名,${nurseName}\n`;
    csv += `导出时间,${now.toLocaleString()}\n\n`;
    csv += '统计概览\n';
    csv += `后装患者总数,${afterloadingPatients.length}\n`;
    csv += `累计治疗次数,${afterloadingTreatments.length}\n`;
    csv += `本月治疗次数,${afterloadingTreatments.filter(tr => {
        if (!tr.treatmentDate) return false;
        const date = new Date(tr.treatmentDate);
        return date.getFullYear() === currentYear && date.getMonth() === currentMonth;
    }).length}\n`;
    csv += `本年治疗次数,${afterloadingTreatments.filter(tr => {
        if (!tr.treatmentDate) return false;
        const date = new Date(tr.treatmentDate);
        return date.getFullYear() === currentYear;
    }).length}\n`;
    csv += `本月协助次数,${assistRecords.filter(ar => {
        if (!ar.assistDate) return false;
        const date = new Date(ar.assistDate);
        return date.getFullYear() === currentYear && date.getMonth() === currentMonth;
    }).length}\n\n`;
    
    csv += '后装患者列表\n';
    csv += '姓名,患者ID,状态,诊断\n';
    afterloadingPatients.forEach(p => {
        csv += `"${p.name}","${p.id}","${p.status}","${p.diagnosis || ''}"\n`;
    });
    
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `护士工作统计_${currentYear}年${currentMonth + 1}月.csv`;
    link.click();
}

function exportNurseToPDF() {
    alert('PDF导出功能需要引入PDF库，当前暂不支持');
}

function exportNurseToText() {
    const patients = system.patients;
    const treatmentRecords = system.treatmentRecords || [];
    const assistRecords = system.assistRecords || [];
    const nurseName = system.currentUser ? system.currentUser.username : '护士';
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();
    
    const afterloadingPatients = patients.filter(p => {
        let ta = p.targetArea;
        if (typeof ta === 'string') {
            try { ta = JSON.parse(ta); } catch(e) { return false; }
        }
        return ta && ta.treatmentMethod === '后装';
    });
    
    const afterloadingTreatments = treatmentRecords.filter(tr => {
        const patient = patients.find(p => p.id === tr.patientId);
        if (!patient) return false;
        let ta = patient.targetArea;
        if (typeof ta === 'string') {
            try { ta = JSON.parse(ta); } catch(e) { return false; }
        }
        return ta && ta.treatmentMethod === '后装';
    });
    
    let text = '护士工作统计报告\n';
    text += `护士姓名: ${nurseName}\n`;
    text += `导出时间: ${now.toLocaleString()}\n`;
    text += '='.repeat(40) + '\n\n';
    text += '【统计概览】\n';
    text += `后装患者总数: ${afterloadingPatients.length}\n`;
    text += `累计治疗次数: ${afterloadingTreatments.length}\n`;
    text += `本月治疗次数: ${afterloadingTreatments.filter(tr => {
        if (!tr.treatmentDate) return false;
        const date = new Date(tr.treatmentDate);
        return date.getFullYear() === currentYear && date.getMonth() === currentMonth;
    }).length}\n`;
    text += `本年治疗次数: ${afterloadingTreatments.filter(tr => {
        if (!tr.treatmentDate) return false;
        const date = new Date(tr.treatmentDate);
        return date.getFullYear() === currentYear;
    }).length}\n\n`;
    
    text += '【后装患者列表】\n';
    afterloadingPatients.forEach(p => {
        text += `- ${p.name} (${p.id}) | 状态: ${p.status} | 诊断: ${p.diagnosis || '-'}\n`;
    });
    
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `护士工作统计_${currentYear}年${currentMonth + 1}月.txt`;
    link.click();
}

function exportNurseToImage() {
    alert('图片导出功能需要引入html2canvas库，当前暂不支持');
}

function showDoctorStatistics() {
    const currentDoctorId = system.currentUser ? system.currentUser.id : null;
    
    if (!currentDoctorId) {
        const content = `
            <h2>📊 医生工作统计</h2>
            <div class="alert alert-warning">请先登录</div>
        `;
        system.showModal(content);
        return;
    }
    
    const myPatients = system.patients.filter(p => p.doctorId === currentDoctorId);
    const myPatientIds = myPatients.map(p => p.id);
    
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();
    
    // 统计我的患者在各阶段数量
    const statusStats = {
        '待靶区': myPatients.filter(p => p.status === '待靶区').length,
        '待计划': myPatients.filter(p => p.status === '待计划').length,
        '待审批': myPatients.filter(p => p.status === '待审批').length,
        '待排程': myPatients.filter(p => p.status === '待排程').length,
        '治疗中': myPatients.filter(p => p.status === '治疗中').length,
        '治疗完成': myPatients.filter(p => p.status === '治疗完成').length
    };
    
    // 本月登记患者
    const monthlyRegistrations = myPatients.filter(p => {
        if (!p.registrationDate) return false;
        const date = new Date(p.registrationDate);
        return date.getFullYear() === currentYear && date.getMonth() === currentMonth;
    });
    
    // 本年登记患者
    const yearlyRegistrations = myPatients.filter(p => {
        if (!p.registrationDate) return false;
        const date = new Date(p.registrationDate);
        return date.getFullYear() === currentYear;
    });
    
    // 治疗方式统计
    const treatmentMethodStats = {};
    myPatients.forEach(p => {
        let targetArea = p.targetArea;
        if (typeof targetArea === 'string') {
            try { targetArea = JSON.parse(targetArea); } catch(e) { targetArea = null; }
        }
        if (targetArea && targetArea.treatmentMethod) {
            const method = targetArea.treatmentMethod;
            treatmentMethodStats[method] = (treatmentMethodStats[method] || 0) + 1;
        }
    });
    
    const maxStatusCount = Math.max(...Object.values(statusStats), 1);
    let statusHTML = Object.entries(statusStats)
        .filter(([_, count]) => count > 0)
        .map(([status, count]) => `
            <div style="margin-bottom: 8px;">
                <div style="display: flex; justify-content: space-between; margin-bottom: 2px;">
                    <span style="font-size: 12px;">${status}</span>
                    <span style="font-size: 12px; font-weight: bold;">${count}人</span>
                </div>
                <div style="background: #e0e0e0; border-radius: 4px; height: 16px; overflow: hidden;">
                    <div style="background: linear-gradient(90deg, #2196F3, #64B5F6); height: 100%; width: ${(count/maxStatusCount)*100}%; border-radius: 4px;"></div>
                </div>
            </div>
        `).join('');
    
    const maxMethodCount = Math.max(...Object.values(treatmentMethodStats), 1);
    let methodHTML = Object.entries(treatmentMethodStats)
        .sort((a, b) => b[1] - a[1])
        .map(([method, count]) => `
            <div style="margin-bottom: 8px;">
                <div style="display: flex; justify-content: space-between; margin-bottom: 2px;">
                    <span style="font-size: 12px;">${method}</span>
                    <span style="font-size: 12px; font-weight: bold;">${count}人</span>
                </div>
                <div style="background: #e0e0e0; border-radius: 4px; height: 16px; overflow: hidden;">
                    <div style="background: linear-gradient(90deg, #9C27B0, #BA68C8); height: 100%; width: ${(count/maxMethodCount)*100}%; border-radius: 4px;"></div>
                </div>
            </div>
        `).join('');
    
    const monthlyPatientList = monthlyRegistrations.map(p => {
        let targetArea = p.targetArea;
        if (typeof targetArea === 'string') {
            try { targetArea = JSON.parse(targetArea); } catch(e) { targetArea = null; }
        }
        return `
            <tr style="border-bottom: 1px solid #eee;">
                <td style="padding: 8px;">${p.name}</td>
                <td style="padding: 8px;">${p.diagnosis || '-'}</td>
                <td style="padding: 8px;">${targetArea?.treatmentMethod || '-'}</td>
                <td style="padding: 8px;">${p.status}</td>
                <td style="padding: 8px;">${p.registrationDate || '-'}</td>
            </tr>
        `;
    }).join('');
    
    const content = `
        <style>
            .stats-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 15px; margin-bottom: 20px; }
            @media (max-width: 600px) { .stats-grid { grid-template-columns: 1fr; } }
            .export-btn { padding: 8px 16px; margin: 5px; border: none; border-radius: 6px; cursor: pointer; font-size: 13px; transition: all 0.2s; }
            .export-btn:hover { transform: translateY(-2px); box-shadow: 0 2px 8px rgba(0,0,0,0.2); }
        </style>
        <h2>📊 医生工作统计</h2>
        
        <div class="info-card" style="margin-bottom: 20px; background: #f5f5f5;">
            <h3 style="margin-bottom: 10px;">📤 导出统计报告</h3>
            <div style="display: flex; flex-wrap: nowrap; gap: 8px; overflow-x: auto;">
                <button class="export-btn" style="background: #4CAF50; color: white; white-space: nowrap;" onclick="exportDoctorToExcel()">
                    📊 导出Excel
                </button>
                <button class="export-btn" style="background: #f44336; color: white; white-space: nowrap;" onclick="exportDoctorToPDF()">
                    📄 导出PDF
                </button>
                <button class="export-btn" style="background: #2196F3; color: white; white-space: nowrap;" onclick="exportDoctorToText()">
                    📝 导出文本
                </button>
                <button class="export-btn" style="background: #9C27B0; color: white; white-space: nowrap;" onclick="exportDoctorToImage()">
                    🖼️ 保存到相册
                </button>
            </div>
        </div>
        
        <div class="stats-grid">
            <div class="info-card" style="text-align: center; background: linear-gradient(135deg, #e3f2fd, #bbdefb);">
                <h3 style="color: #1565c0; margin-bottom: 10px;">我的患者</h3>
                <p style="font-size: 48px; font-weight: bold; color: #1565c0; margin: 0;">${myPatients.length}</p>
                <p style="color: #666; font-size: 12px; margin-top: 5px;">累计登记</p>
            </div>
            <div class="info-card" style="text-align: center; background: linear-gradient(135deg, #e8f5e9, #c8e6c9);">
                <h3 style="color: #2e7d32; margin-bottom: 10px;">治疗完成</h3>
                <p style="font-size: 48px; font-weight: bold; color: #2e7d32; margin: 0;">${statusStats['治疗完成']}</p>
                <p style="color: #666; font-size: 12px; margin-top: 5px;">已完成治疗</p>
            </div>
        </div>
        
        <div class="stats-grid">
            <div class="info-card" style="text-align: center; background: linear-gradient(135deg, #fff3e0, #ffe0b2);">
                <h3 style="color: #e65100; margin-bottom: 10px;">本月登记</h3>
                <p style="font-size: 36px; font-weight: bold; color: #e65100; margin: 0;">${monthlyRegistrations.length}</p>
                <p style="color: #666; font-size: 12px; margin-top: 5px;">${currentYear}年${currentMonth + 1}月</p>
            </div>
            <div class="info-card" style="text-align: center; background: linear-gradient(135deg, #fce4ec, #f8bbd9);">
                <h3 style="color: #c2185b; margin-bottom: 10px;">本年登记</h3>
                <p style="font-size: 36px; font-weight: bold; color: #c2185b; margin: 0;">${yearlyRegistrations.length}</p>
                <p style="color: #666; font-size: 12px; margin-top: 5px;">${currentYear}年</p>
            </div>
        </div>
        
        <div class="info-card" style="margin-bottom: 20px;">
            <h3>👥 患者状态分布</h3>
            ${statusHTML || '<p style="color: #666;">暂无数据</p>'}
        </div>
        
        <div class="info-card" style="margin-bottom: 20px;">
            <h3>💉 治疗方式统计</h3>
            ${methodHTML || '<p style="color: #666;">暂无数据</p>'}
        </div>
        
        <div class="info-card">
            <h3>📋 ${currentYear}年${currentMonth + 1}月登记患者 (${monthlyRegistrations.length}人)</h3>
            <div style="overflow-x: auto;">
                <table style="width: 100%; border-collapse: collapse;">
                    <thead>
                        <tr style="background: #f5f5f5;">
                            <th style="padding: 10px; text-align: left;">姓名</th>
                            <th style="padding: 10px; text-align: left;">诊断</th>
                            <th style="padding: 10px; text-align: left;">治疗方式</th>
                            <th style="padding: 10px; text-align: left;">状态</th>
                            <th style="padding: 10px; text-align: left;">登记日期</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${monthlyPatientList || '<tr><td colspan="5" style="text-align: center; padding: 20px; color: #666;">本月暂无登记患者</td></tr>'}
                    </tbody>
                </table>
            </div>
        </div>
    `;
    system.showModal(content);
}

function exportDoctorToExcel() {
    const currentDoctorId = system.currentUser ? system.currentUser.id : null;
    const doctorName = system.currentUser ? system.currentUser.username : '医生';
    const myPatients = system.patients.filter(p => currentDoctorId && p.doctorId === currentDoctorId);
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();
    
    let csv = '\uFEFF医生工作统计报告\n';
    csv += `医生姓名,${doctorName}\n`;
    csv += `导出时间,${now.toLocaleString()}\n\n`;
    csv += '统计概览\n';
    csv += `我的患者总数,${myPatients.length}\n`;
    csv += `治疗完成,${myPatients.filter(p => p.status === '治疗完成').length}\n`;
    csv += `本月登记,${myPatients.filter(p => {
        if (!p.registrationDate) return false;
        const date = new Date(p.registrationDate);
        return date.getFullYear() === currentYear && date.getMonth() === currentMonth;
    }).length}\n`;
    csv += `本年登记,${myPatients.filter(p => {
        if (!p.registrationDate) return false;
        const date = new Date(p.registrationDate);
        return date.getFullYear() === currentYear;
    }).length}\n\n`;
    
    csv += '患者列表\n';
    csv += '姓名,患者ID,性别,年龄,诊断,状态,登记日期\n';
    myPatients.forEach(p => {
        csv += `"${p.name}","${p.id}","${p.gender || ''}","${p.age || ''}","${p.diagnosis || ''}","${p.status}","${p.registrationDate || ''}"\n`;
    });
    
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `医生工作统计_${currentYear}年${currentMonth + 1}月.csv`;
    link.click();
}

function exportDoctorToPDF() {
    alert('PDF导出功能需要引入PDF库，当前暂不支持');
}

function exportDoctorToImage() {
    const currentDoctorId = system.currentUser ? system.currentUser.id : null;
    const doctorName = system.currentUser ? system.currentUser.username : '医生';
    const myPatients = system.patients.filter(p => currentDoctorId && p.doctorId === currentDoctorId);
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();
    
    const statusStats = {
        '待靶区': myPatients.filter(p => p.status === '待靶区').length,
        '待计划': myPatients.filter(p => p.status === '待计划').length,
        '待审批': myPatients.filter(p => p.status === '待审批').length,
        '待排程': myPatients.filter(p => p.status === '待排程').length,
        '治疗中': myPatients.filter(p => p.status === '治疗中').length,
        '治疗完成': myPatients.filter(p => p.status === '治疗完成').length
    };
    
    const monthlyRegistrations = myPatients.filter(p => {
        if (!p.registrationDate) return false;
        const date = new Date(p.registrationDate);
        return date.getFullYear() === currentYear && date.getMonth() === currentMonth;
    });
    
    const yearlyRegistrations = myPatients.filter(p => {
        if (!p.registrationDate) return false;
        const date = new Date(p.registrationDate);
        return date.getFullYear() === currentYear;
    });
    
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    canvas.width = 800;
    canvas.height = 1200;
    
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    ctx.fillStyle = '#2196F3';
    ctx.fillRect(0, 0, canvas.width, 60);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 28px Microsoft YaHei';
    ctx.fillText('📊 医生工作统计报告', 20, 40);
    
    ctx.font = '14px Microsoft YaHei';
    ctx.fillStyle = '#666666';
    ctx.fillText(`医生姓名: ${doctorName}`, 20, 85);
    ctx.fillText(`导出时间: ${now.toLocaleString()}`, 20, 105);
    
    ctx.fillStyle = '#e3f2fd';
    ctx.fillRect(20, 130, 370, 100);
    ctx.fillStyle = '#1565c0';
    ctx.font = 'bold 48px Microsoft YaHei';
    ctx.fillText(`${myPatients.length}`, 180, 185);
    ctx.font = '14px Microsoft YaHei';
    ctx.fillText('我的患者', 165, 215);
    
    ctx.fillStyle = '#e8f5e9';
    ctx.fillRect(410, 130, 370, 100);
    ctx.fillStyle = '#2e7d32';
    ctx.font = 'bold 48px Microsoft YaHei';
    ctx.fillText(`${statusStats['治疗完成']}`, 570, 185);
    ctx.font = '14px Microsoft YaHei';
    ctx.fillText('治疗完成', 555, 215);
    
    ctx.fillStyle = '#fff3e0';
    ctx.fillRect(20, 250, 370, 80);
    ctx.fillStyle = '#e65100';
    ctx.font = 'bold 36px Microsoft YaHei';
    ctx.fillText(`${monthlyRegistrations.length}`, 180, 295);
    ctx.font = '14px Microsoft YaHei';
    ctx.fillText(`本月登记 (${currentYear}年${currentMonth + 1}月)`, 130, 315);
    
    ctx.fillStyle = '#fce4ec';
    ctx.fillRect(410, 250, 370, 80);
    ctx.fillStyle = '#c2185b';
    ctx.font = 'bold 36px Microsoft YaHei';
    ctx.fillText(`${yearlyRegistrations.length}`, 570, 295);
    ctx.font = '14px Microsoft YaHei';
    ctx.fillText(`本年登记 (${currentYear}年)`, 520, 315);
    
    ctx.fillStyle = '#333333';
    ctx.font = 'bold 18px Microsoft YaHei';
    ctx.fillText('👥 患者状态分布', 20, 370);
    
    let yPos = 400;
    const maxStatus = Math.max(...Object.values(statusStats), 1);
    Object.entries(statusStats).filter(([_, v]) => v > 0).forEach(([status, count]) => {
        ctx.fillStyle = '#333333';
        ctx.font = '14px Microsoft YaHei';
        ctx.fillText(`${status}: ${count}人`, 30, yPos);
        
        ctx.fillStyle = '#e0e0e0';
        ctx.fillRect(200, yPos - 15, 580, 20);
        ctx.fillStyle = '#2196F3';
        ctx.fillRect(200, yPos - 15, 580 * (count / maxStatus), 20);
        yPos += 35;
    });
    
    ctx.fillStyle = '#333333';
    ctx.font = 'bold 18px Microsoft YaHei';
    ctx.fillText(`📋 ${currentYear}年${currentMonth + 1}月登记患者`, 20, yPos + 20);
    
    ctx.fillStyle = '#f5f5f5';
    ctx.fillRect(20, yPos + 40, 760, 30);
    ctx.fillStyle = '#333333';
    ctx.font = 'bold 14px Microsoft YaHei';
    ctx.fillText('姓名', 30, yPos + 60);
    ctx.fillText('诊断', 200, yPos + 60);
    ctx.fillText('状态', 400, yPos + 60);
    ctx.fillText('登记日期', 550, yPos + 60);
    
    yPos += 80;
    ctx.font = '14px Microsoft YaHei';
    monthlyRegistrations.slice(0, 8).forEach(p => {
        ctx.fillStyle = '#333333';
        ctx.fillText(p.name, 30, yPos);
        ctx.fillText((p.diagnosis || '-').substring(0, 10), 200, yPos);
        ctx.fillText(p.status, 400, yPos);
        ctx.fillText(p.registrationDate || '-', 550, yPos);
        yPos += 28;
    });
    
    ctx.fillStyle = '#f5f5f5';
    ctx.fillRect(0, canvas.height - 40, canvas.width, 40);
    ctx.fillStyle = '#666666';
    ctx.font = '12px Microsoft YaHei';
    ctx.fillText('放疗流程管理系统', 20, canvas.height - 15);
    
    const link = document.createElement('a');
    link.download = `医生工作统计_${doctorName}_${currentYear}年${currentMonth + 1}月.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
    alert('图片已保存到相册！');
}

function exportDoctorToText() {
    const currentDoctorId = system.currentUser ? system.currentUser.id : null;
    const doctorName = system.currentUser ? system.currentUser.username : '医生';
    const myPatients = system.patients.filter(p => currentDoctorId && p.doctorId === currentDoctorId);
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();
    
    let text = '医生工作统计报告\n';
    text += `医生姓名: ${doctorName}\n`;
    text += `导出时间: ${now.toLocaleString()}\n`;
    text += '='.repeat(40) + '\n\n';
    text += '【统计概览】\n';
    text += `我的患者总数: ${myPatients.length}\n`;
    text += `治疗完成: ${myPatients.filter(p => p.status === '治疗完成').length}\n`;
    text += `本月登记: ${myPatients.filter(p => {
        if (!p.registrationDate) return false;
        const date = new Date(p.registrationDate);
        return date.getFullYear() === currentYear && date.getMonth() === currentMonth;
    }).length}\n`;
    text += `本年登记: ${myPatients.filter(p => {
        if (!p.registrationDate) return false;
        const date = new Date(p.registrationDate);
        return date.getFullYear() === currentYear;
    }).length}\n\n`;
    
    text += '【患者列表】\n';
    myPatients.forEach(p => {
        text += `- ${p.name} (${p.id}) | 状态: ${p.status} | 诊断: ${p.diagnosis || '-'}\n`;
    });
    
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `医生工作统计_${currentYear}年${currentMonth + 1}月.txt`;
    link.click();
}

function showDoctorPatients() {
    const currentDoctorId = system.currentUser ? system.currentUser.id : null;
    
    if (!currentDoctorId) {
        const content = `
            <h2>患者列表</h2>
            <div class="alert alert-warning">请先登录</div>
        `;
        system.showModal(content);
        return;
    }
    
    const myPatients = system.patients.filter(p => p.doctorId === currentDoctorId);
    
    if (myPatients.length === 0) {
        const content = `
            <h2>患者列表</h2>
            <div class="alert alert-info">暂无患者信息</div>
        `;
        system.showModal(content);
        return;
    }

    let patientList = myPatients.map(p => `
        <div class="info-card">
            <h3>${p.name} (${p.id})</h3>
            <div class="info-row">
                <span class="info-label">性别:</span>
                <span class="info-value">${p.gender}</span>
            </div>
            <div class="info-row">
                <span class="info-label">年龄:</span>
                <span class="info-value">${p.age} 岁</span>
            </div>
            <div class="info-row">
                <span class="info-label">诊断:</span>
                <span class="info-value">${p.diagnosis}</span>
            </div>
            <div class="info-row">
                <span class="info-label">状态:</span>
                <span class="info-value"><span class="status-badge status-${p.status === '治疗完成' ? 'completed' : 'inprogress'}">${p.status}</span></span>
            </div>
        </div>
    `).join('');

    const content = `
        <h2>患者列表</h2>
        <p style="color: #666; margin-bottom: 15px;">共 ${myPatients.length} 位患者</p>
        <div>${patientList}</div>
    `;
    system.showModal(content);
}

async function showMyPatients() {
    const currentDoctorId = system.currentUser ? system.currentUser.id : null;
    
    if (!currentDoctorId) {
        const content = `
            <h2>我的患者</h2>
            <div class="alert alert-warning">请先登录</div>
        `;
        system.showModal(content);
        return;
    }
    
    const myPatients = system.patients.filter(p => p.doctorId === currentDoctorId);
    
    if (myPatients.length === 0) {
        const content = `
            <h2>我的患者</h2>
            <div class="alert alert-info">暂无患者信息</div>
        `;
        system.showModal(content);
        return;
    }

    let patientList = myPatients.map(p => {
        const schedule = system.schedules.find(s => s.patientId === p.id);
        const plan = system.plans.find(pl => pl.patientId === p.id);
        
        return `
            <div class="info-card" onclick="showPatientDetail('${p.id}')" style="cursor: pointer; transition: all 0.2s;">
                <h3 style="display: flex; justify-content: space-between; align-items: center;">
                    ${p.name} 
                    <span style="font-size: 12px; color: #666;">${p.id}</span>
                </h3>
                <div class="info-row">
                    <span class="info-label">性别:</span>
                    <span class="info-value">${p.gender || '未设置'}</span>
                </div>
                <div class="info-row">
                    <span class="info-label">年龄:</span>
                    <span class="info-value">${p.age || '未设置'} 岁</span>
                </div>
                <div class="info-row">
                    <span class="info-label">诊断:</span>
                    <span class="info-value">${p.diagnosis || '未设置'}</span>
                </div>
                <div class="info-row">
                    <span class="info-label">放疗部位:</span>
                    <span class="info-value">${p.bodyPart || '未设置'}</span>
                </div>
                <div class="info-row">
                    <span class="info-label">状态:</span>
                    <span class="info-value"><span class="status-badge status-${p.status === '治疗完成' ? 'completed' : p.status === '待靶区' ? 'pending' : 'inprogress'}">${p.status || '未知'}</span></span>
                </div>
                ${schedule ? `
                <div class="info-row">
                    <span class="info-label">治疗进度:</span>
                    <span class="info-value">${schedule.completedFractions}/${schedule.totalFractions} 次</span>
                </div>
                ` : ''}
                <div style="text-align: center; margin-top: 10px; color: #2196F3; font-size: 14px;">
                    点击查看详情 →
                </div>
            </div>
        `;
    }).join('');

    const content = `
        <h2>我的患者</h2>
        <p style="color: #666; margin-bottom: 15px;">共 ${system.patients.length} 位患者</p>
        <div>${patientList}</div>
    `;
    system.showModal(content);
}

function showPatientDetail(patientId) {
    const patient = system.patients.find(p => p.id === patientId);
    if (!patient) {
        alert('患者不存在');
        return;
    }
    
    let targetArea = patient.targetArea;
    if (typeof targetArea === 'string') {
        try {
            targetArea = JSON.parse(targetArea);
        } catch (e) {
            console.warn('解析targetArea失败:', e);
            targetArea = null;
        }
    }
    
    const plans = system.plans.filter(pl => pl.patientId === patientId);
    const schedules = system.schedules.filter(s => s.patientId === patientId);
    const treatmentRecords = system.treatmentRecords.filter(tr => tr.patientId === patientId);
    const communications = system.communicationRecords.filter(c => c.patientId === patientId);
    
    let plansHtml = '';
    if (plans.length > 0) {
        plansHtml = plans.map(plan => {
            let dose = plan.dose || plan.prescribedDose || 0;
            let fractionDose = plan.fractionDose || 0;
            let fractionCount = plan.fractionCount || 0;
            
            if (dose === 0 && targetArea) {
                dose = targetArea.prescribedDose || 0;
                fractionCount = targetArea.fractionCount || fractionCount;
            }
            
            if (fractionDose === 0 && dose > 0 && fractionCount > 0) {
                fractionDose = (dose / fractionCount).toFixed(2);
            }
            
            return `
            <div class="info-card" style="background: #f9f9f9;">
                <h4>计划 ${plan.id}</h4>
                <div class="info-row">
                    <span class="info-label">计划名称:</span>
                    <span class="info-value">${plan.name || '未命名'}</span>
                </div>
                <div class="info-row">
                    <span class="info-label">总剂量:</span>
                    <span class="info-value">${dose} Gy</span>
                </div>
                <div class="info-row">
                    <span class="info-label">单次剂量:</span>
                    <span class="info-value">${fractionDose} Gy</span>
                </div>
                <div class="info-row">
                    <span class="info-label">分割次数:</span>
                    <span class="info-value">${fractionCount} 次</span>
                </div>
                <div class="info-row">
                    <span class="info-label">物理师:</span>
                    <span class="info-value">${plan.physicist || '未分配'}</span>
                </div>
                <div class="info-row">
                    <span class="info-label">状态:</span>
                    <span class="info-value"><span class="status-badge status-${plan.status === '已批准' ? 'completed' : plan.status === '待审批' ? 'pending' : 'inprogress'}">${plan.status || '未知'}</span></span>
                </div>
                <div class="info-row">
                    <span class="info-label">创建日期:</span>
                    <span class="info-value">${plan.creationDate || '未知'}</span>
                </div>
                ${plan.approvalDate ? `
                <div class="info-row">
                    <span class="info-label">审批日期:</span>
                    <span class="info-value">${plan.approvalDate}</span>
                </div>
                ` : ''}
            </div>
        `;
        }).join('');
    } else {
        plansHtml = '<div class="alert alert-info">暂无治疗计划</div>';
    }
    
    let schedulesHtml = '';
    if (schedules.length > 0) {
        schedulesHtml = schedules.map(schedule => `
            <div class="info-card" style="background: #f9f9f9;">
                <h4>排程 ${schedule.id}</h4>
                <div class="info-row">
                    <span class="info-label">开始日期:</span>
                    <span class="info-value">${schedule.startDate || '未设置'}</span>
                </div>
                <div class="info-row">
                    <span class="info-label">总次数:</span>
                    <span class="info-value">${schedule.totalFractions || 0} 次</span>
                </div>
                <div class="info-row">
                    <span class="info-label">已完成:</span>
                    <span class="info-value">${schedule.completedFractions || 0} 次</span>
                </div>
                <div class="info-row">
                    <span class="info-label">剩余次数:</span>
                    <span class="info-value">${(schedule.totalFractions || 0) - (schedule.completedFractions || 0)} 次</span>
                </div>
                <div class="info-row">
                    <span class="info-label">状态:</span>
                    <span class="info-value"><span class="status-badge status-${schedule.status === '已完成' ? 'completed' : 'inprogress'}">${schedule.status || '未知'}</span></span>
                </div>
            </div>
        `).join('');
    } else {
        schedulesHtml = '<div class="alert alert-info">暂无排程信息</div>';
    }
    
    let treatmentHtml = '';
    if (treatmentRecords.length > 0) {
        treatmentHtml = `
            <div style="max-height: 200px; overflow-y: auto;">
                ${treatmentRecords.slice(-5).reverse().map((record, index) => `
                    <div style="padding: 8px; border-bottom: 1px solid #eee;">
                        <span style="font-weight: 500;">第${record.fractionNumber || (treatmentRecords.length - index)}次</span>
                        <span style="margin-left: 10px; color: #666;">${record.treatmentDate || '未知日期'} ${record.treatmentTime || ''}</span>
                        <span style="margin-left: 10px;">${record.dose || '-'} Gy</span>
                    </div>
                `).join('')}
            </div>
            <p style="color: #666; font-size: 12px; margin-top: 5px;">显示最近5次治疗记录</p>
        `;
    } else {
        treatmentHtml = '<div class="alert alert-info">暂无治疗记录</div>';
    }
    
    const content = `
        <h2>患者详细信息</h2>
        
        <div class="info-card">
            <h3>基本信息</h3>
            <div class="info-row">
                <span class="info-label">患者ID:</span>
                <span class="info-value">${patient.id}</span>
            </div>
            <div class="info-row">
                <span class="info-label">姓名:</span>
                <span class="info-value">${patient.name}</span>
            </div>
            <div class="info-row">
                <span class="info-label">性别:</span>
                <span class="info-value">${patient.gender || '未设置'}</span>
            </div>
            <div class="info-row">
                <span class="info-label">年龄:</span>
                <span class="info-value">${patient.age || '未设置'} 岁</span>
            </div>
            <div class="info-row">
                <span class="info-label">手机号:</span>
                <span class="info-value">${patient.phone || '未设置'}</span>
            </div>
            <div class="info-row">
                <span class="info-label">诊断:</span>
                <span class="info-value">${patient.diagnosis || '未设置'}</span>
                <button onclick="event.stopPropagation(); editPatientDiagnosis('${patient.id}')" style="margin-left: 10px; padding: 2px 8px; font-size: 12px; background: #2196F3; color: white; border: none; border-radius: 4px; cursor: pointer;">编辑</button>
            </div>
            <div class="info-row">
                <span class="info-label">放疗部位:</span>
                <span class="info-value">${patient.bodyPart || '未设置'}</span>
            </div>
            <div class="info-row">
                <span class="info-label">医嘱:</span>
                <span class="info-value" style="white-space: pre-wrap;">${patient.medicalAdvice || '未设置'}</span>
            </div>
            <div class="info-row">
                <span class="info-label">登记日期:</span>
                <span class="info-value">${patient.registrationDate || '未知'}</span>
            </div>
            <div class="info-row">
                <span class="info-label">当前状态:</span>
                <span class="info-value"><span class="status-badge status-${patient.status === '治疗完成' ? 'completed' : patient.status === '待靶区' ? 'pending' : 'inprogress'}">${patient.status || '未知'}</span></span>
            </div>
        </div>
        
        <div class="info-card">
            <h3>靶区信息</h3>
            ${targetArea ? `
                <div class="info-row">
                    <span class="info-label">靶区名称:</span>
                    <span class="info-value">${targetArea.name || '未设置'}</span>
                </div>
                <div class="info-row">
                    <span class="info-label">靶区描述:</span>
                    <span class="info-value">${targetArea.description || '未设置'}</span>
                </div>
                <div class="info-row">
                    <span class="info-label">处方剂量:</span>
                    <span class="info-value">${targetArea.prescribedDose || 0} Gy</span>
                </div>
                <div class="info-row">
                    <span class="info-label">分割次数:</span>
                    <span class="info-value">${targetArea.fractionCount || 0} 次</span>
                </div>
                <div class="info-row">
                    <span class="info-label">放疗类型:</span>
                    <span class="info-value">${targetArea.treatmentType || '未设置'}</span>
                </div>
                <div class="info-row">
                    <span class="info-label">治疗方式:</span>
                    <span class="info-value">${targetArea.treatmentMethod || '未设置'}</span>
                </div>
                <div class="info-row">
                    <span class="info-label">完成日期:</span>
                    <span class="info-value">${targetArea.completedDate || '未完成'}</span>
                </div>
            ` : '<div class="alert alert-info">暂无靶区信息</div>'}
        </div>
        
        <div class="info-card">
            <h3>治疗计划 (${plans.length}个)</h3>
            ${plansHtml}
        </div>
        
        <div class="info-card">
            <h3>排程信息 (${schedules.length}个)</h3>
            ${schedulesHtml}
        </div>
        
        <div class="info-card">
            <h3>治疗记录 (${treatmentRecords.length}次)</h3>
            ${treatmentHtml}
        </div>
        
        <div class="info-card" style="background: #f5f5f5;">
            <h3>患者操作</h3>
            <div style="display: flex; gap: 10px; flex-wrap: wrap;">
                <button onclick="showPatientFollowUp('${patientId}')" class="btn-submit" style="flex: 1; background: #4CAF50;">
                    📞 患者回访
                </button>
                <button onclick="sendMessageToPatient('${patientId}')" class="btn-submit" style="flex: 1; background: #2196F3;">
                    💬 发送信息
                </button>
                <button onclick="showPatientMessages('${patientId}')" class="btn-submit" style="flex: 1; background: #ff9800;">
                    📬 患者消息
                    ${system.communicationRecords.filter(c => c.patientId === patientId && c.sender === '患者' && c.status === '待回复').length > 0 
                        ? `<span style="background: #f44336; color: white; border-radius: 50%; padding: 2px 6px; font-size: 11px; margin-left: 5px;">${system.communicationRecords.filter(c => c.patientId === patientId && c.sender === '患者' && c.status === '待回复').length}</span>` 
                        : ''}
                </button>
            </div>
        </div>
        
        <div style="text-align: center; margin-top: 20px;">
            <button onclick="system.closeModal(); showMyPatients();" class="btn-submit" style="background: #666;">
                返回患者列表
            </button>
        </div>
    `;
    
    system.showModal(content);
}

function showPatientFollowUp(patientId) {
    const patient = system.patients.find(p => p.id === patientId);
    if (!patient) return;
    
    const followUpRecords = system.followUpRecords ? system.followUpRecords.filter(f => f.patientId === patientId) : [];
    
    let recordsHtml = '';
    if (followUpRecords.length > 0) {
        recordsHtml = followUpRecords.map(record => `
            <div class="info-card" style="background: #f9f9f9; margin-bottom: 10px;">
                <div class="info-row">
                    <span class="info-label">回访日期:</span>
                    <span class="info-value">${record.followUpDate}</span>
                </div>
                <div class="info-row">
                    <span class="info-label">回访方式:</span>
                    <span class="info-value">${record.method}</span>
                </div>
                <div class="info-row">
                    <span class="info-label">患者状况:</span>
                    <span class="info-value">${record.patientCondition}</span>
                </div>
                <div class="info-row">
                    <span class="info-label">回访内容:</span>
                    <span class="info-value">${record.content}</span>
                </div>
                ${record.nextFollowUp ? `
                <div class="info-row">
                    <span class="info-label">下次回访:</span>
                    <span class="info-value">${record.nextFollowUp}</span>
                </div>
                ` : ''}
            </div>
        `).join('');
    } else {
        recordsHtml = '<div class="alert alert-info">暂无回访记录</div>';
    }
    
    const content = `
        <h2>📞 患者回访 - ${patient.name}</h2>
        
        <div class="info-card" style="margin-bottom: 20px;">
            <h3>添加回访记录</h3>
            <form id="followUpForm">
                <div class="form-group">
                    <label>回访日期</label>
                    <input type="date" id="followUpDate" required value="${new Date().toISOString().split('T')[0]}">
                </div>
                <div class="form-group">
                    <label>回访方式</label>
                    <select id="followUpMethod" required>
                        <option value="电话">电话</option>
                        <option value="微信">微信</option>
                        <option value="门诊">门诊</option>
                        <option value="家访">家访</option>
                    </select>
                </div>
                <div class="form-group">
                    <label>患者状况</label>
                    <select id="patientFollowUpCondition" required>
                        <option value="良好">良好</option>
                        <option value="一般">一般</option>
                        <option value="较差">较差</option>
                        <option value="需复诊">需复诊</option>
                    </select>
                </div>
                <div class="form-group">
                    <label>回访内容</label>
                    <textarea id="followUpContent" required placeholder="记录回访的具体内容"></textarea>
                </div>
                <div class="form-group">
                    <label>下次回访日期</label>
                    <input type="date" id="nextFollowUp">
                </div>
                <button type="submit" class="btn-submit">保存回访记录</button>
            </form>
        </div>
        
        <div class="info-card">
            <h3>历史回访记录 (${followUpRecords.length}次)</h3>
            ${recordsHtml}
        </div>
    `;
    
    system.showModal(content);
    
    document.getElementById('followUpForm').addEventListener('submit', (e) => {
        e.preventDefault();
        
        const record = {
            id: system.generateId('FU'),
            patientId: patientId,
            followUpDate: document.getElementById('followUpDate').value,
            method: document.getElementById('followUpMethod').value,
            patientCondition: document.getElementById('patientFollowUpCondition').value,
            content: document.getElementById('followUpContent').value,
            nextFollowUp: document.getElementById('nextFollowUp').value,
            doctor: '医生',
            created_at: new Date().toISOString()
        };
        
        if (!system.followUpRecords) system.followUpRecords = [];
        system.followUpRecords.push(record);
        
        localStorage.setItem('radiotherapy_followUpRecords', JSON.stringify(system.followUpRecords));
        
        showPatientFollowUp(patientId);
    });
}

function sendMessageToPatient(patientId) {
    const patient = system.patients.find(p => p.id === patientId);
    if (!patient) return;
    
    const messages = system.communicationRecords.filter(c => c.patientId === patientId);
    
    let messagesHtml = '';
    if (messages.length > 0) {
        messagesHtml = messages.slice(-5).reverse().map(msg => `
            <div class="info-card" style="background: ${msg.sender === '医生' ? '#e3f2fd' : '#f5f5f5'}; margin-bottom: 10px;">
                <div style="display: flex; justify-content: space-between; margin-bottom: 5px;">
                    <span style="font-weight: bold;">${msg.sender}</span>
                    <span style="color: #666; font-size: 12px;">${msg.creationDate || msg.created_at}</span>
                </div>
                <p style="margin: 5px 0;">${msg.content}</p>
            </div>
        `).join('');
    } else {
        messagesHtml = '<div class="alert alert-info">暂无消息记录</div>';
    }
    
    const content = `
        <h2>💬 发送信息 - ${patient.name}</h2>
        
        <div class="info-card" style="margin-bottom: 20px;">
            <h3>发送新消息</h3>
            <form id="messageForm">
                <div class="form-group">
                    <label>消息类型</label>
                    <select id="messageType">
                        <option value="治疗提醒">治疗提醒</option>
                        <option value="复诊通知">复诊通知</option>
                        <option value="注意事项">注意事项</option>
                        <option value="其他">其他</option>
                    </select>
                </div>
                <div class="form-group">
                    <label>消息内容</label>
                    <textarea id="messageContent" required placeholder="输入要发送给患者的消息"></textarea>
                </div>
                <div style="display: flex; gap: 10px;">
                    <button type="submit" class="btn-submit" style="flex: 1; background: #4CAF50;">
                        📤 发送消息
                    </button>
                    <button type="button" onclick="sendVoiceMessage('${patientId}')" class="btn-submit" style="flex: 1; background: #ff9800;">
                        🔊 语音通知
                    </button>
                </div>
            </form>
        </div>
        
        <div class="info-card">
            <h3>历史消息 (${messages.length}条)</h3>
            ${messagesHtml}
        </div>
    `;
    
    system.showModal(content);
    
    document.getElementById('messageForm').addEventListener('submit', (e) => {
        e.preventDefault();
        
        const message = {
            id: system.generateId('MSG'),
            patientId: patientId,
            type: document.getElementById('messageType').value,
            content: document.getElementById('messageContent').value,
            sender: '医生',
            status: '已发送',
            creationDate: new Date().toISOString().split('T')[0],
            created_at: new Date().toISOString()
        };
        
        system.communicationRecords.push(message);
        system.quickSave(['communicationRecords']);
        
        alert(`消息已发送给患者 ${patient.name}\n手机号：${patient.phone}`);
        sendMessageToPatient(patientId);
    });
}

function sendVoiceMessage(patientId) {
    const patient = system.patients.find(p => p.id === patientId);
    if (!patient) return;
    
    const content = `
        <h2>🔊 语音通知 - ${patient.name}</h2>
        <form id="voiceForm">
            <div class="form-group">
                <label>选择语音内容</label>
                <select id="voiceType">
                    <option value="治疗提醒">治疗提醒</option>
                    <option value="复诊通知">复诊通知</option>
                    <option value="注意事项">注意事项</option>
                </select>
            </div>
            <div class="form-group">
                <label>自定义内容（可选）</label>
                <textarea id="voiceContent" placeholder="输入自定义语音内容"></textarea>
            </div>
            <button type="submit" class="btn-submit" style="width: 100%;">🔊 播放语音</button>
        </form>
    `;
    
    system.showModal(content);
    
    document.getElementById('voiceForm').addEventListener('submit', (e) => {
        e.preventDefault();
        
        const voiceType = document.getElementById('voiceType').value;
        const customContent = document.getElementById('voiceContent').value;
        
        let voiceText = customContent || `${patient.name}，您好。`;
        
        if (!customContent) {
            switch(voiceType) {
                case '治疗提醒':
                    voiceText = `${patient.name}，您好。请按时到医院进行治疗。`;
                    break;
                case '复诊通知':
                    voiceText = `${patient.name}，您好。请按时到医院进行复诊。`;
                    break;
                case '注意事项':
                    voiceText = `${patient.name}，您好。请注意休息，按时服药，如有不适请及时就医。`;
                    break;
            }
        }
        
        if ('speechSynthesis' in window) {
            const utterance = new SpeechSynthesisUtterance(voiceText);
            utterance.lang = 'zh-CN';
            utterance.rate = 1;
            utterance.pitch = 1;
            utterance.volume = 1;
            speechSynthesis.speak(utterance);
            
            const message = {
                id: system.generateId('MSG'),
                patientId: patientId,
                type: voiceType,
                content: voiceText,
                sender: '医生',
                status: '已发送',
                isVoice: true,
                creationDate: new Date().toISOString().split('T')[0],
                created_at: new Date().toISOString()
            };
            
            system.communicationRecords.push(message);
            system.quickSave(['communicationRecords']);
            
            alert(`语音通知已发送给患者 ${patient.name}`);
        } else {
            alert('您的浏览器不支持语音功能');
        }
    });
}

function showPatientMessages(patientId) {
    const patient = system.patients.find(p => p.id === patientId);
    if (!patient) return;
    
    const now = new Date();
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    
    const patientMessages = system.communicationRecords.filter(c => {
        if (c.patientId !== patientId || c.sender !== '患者') return false;
        const msgDate = new Date(c.created_at || c.creationDate);
        return msgDate >= sevenDaysAgo;
    });
    
    let messagesHtml = '';
    if (patientMessages.length > 0) {
        messagesHtml = patientMessages.map(msg => {
            let date = '未知时间';
            if (msg.created_at) {
                const d = new Date(msg.created_at);
                date = d.toLocaleDateString('zh-CN') + ' ' + d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
            }
            
            return `
                <div class="info-card" style="background: ${msg.status === '待回复' ? '#fff3e0' : '#f9f9f9'}; margin-bottom: 15px; border-left: 4px solid ${msg.status === '待回复' ? '#ff9800' : '#4CAF50'};">
                    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
                        <div>
                            <span style="font-weight: bold; color: #ff9800;">📤 ${msg.type || '消息'}</span>
                            <span class="status-badge" style="margin-left: 10px; background: ${msg.status === '待回复' ? '#ff9800' : '#4CAF50'}; color: white;">
                                ${msg.status}
                            </span>
                        </div>
                        <span style="color: #666; font-size: 12px;">${date}</span>
                    </div>
                    <p style="margin: 10px 0; padding: 10px; background: white; border-radius: 5px;">${msg.content}</p>
                    
                    ${msg.reply ? `
                        <div style="margin-top: 10px; padding: 10px; background: #e3f2fd; border-radius: 5px;">
                            <span style="font-weight: bold; color: #1565c0;">👨‍⚕️ 您的回复:</span>
                            <p style="margin: 5px 0;">${msg.reply}</p>
                        </div>
                    ` : `
                        <form id="replyForm-${msg.id}" style="margin-top: 10px;">
                            <div class="form-group">
                                <textarea id="replyContent-${msg.id}" placeholder="输入回复内容..." required style="min-height: 60px;"></textarea>
                            </div>
                            <button type="submit" class="btn-submit" style="background: #4CAF50;">📤 回复患者</button>
                        </form>
                    `}
                </div>
            `;
        }).join('');
        
        setTimeout(() => {
            patientMessages.forEach(msg => {
                if (!msg.reply) {
                    const form = document.getElementById(`replyForm-${msg.id}`);
                    if (form) {
                        form.addEventListener('submit', (e) => {
                            e.preventDefault();
                            const replyContent = document.getElementById(`replyContent-${msg.id}`).value;
                            msg.reply = replyContent;
                            msg.status = '已回复';
                            msg.replyDate = new Date().toISOString().split('T')[0];
                            
                            system.quickSave(['communicationRecords']);
                            alert('回复已发送');
                            showPatientMessages(patientId);
                        });
                    }
                }
            });
        }, 100);
    } else {
        messagesHtml = '<div class="alert alert-info">暂无患者消息</div>';
    }
    
    const content = `
        <h2>📬 患者消息 - ${patient.name}</h2>
        <p style="color: #666; margin-bottom: 15px;">共 ${patientMessages.length} 条消息，${patientMessages.filter(m => m.status === '待回复').length} 条待回复</p>
        ${messagesHtml}
    `;
    
    system.showModal(content);
}

async function editPatientDiagnosis(patientId) {
    const patient = system.patients.find(p => p.id === patientId);
    if (!patient) {
        alert('患者不存在');
        return;
    }
    
    const content = `
        <h2>编辑诊断信息</h2>
        <form id="diagnosisForm">
            <div class="form-group">
                <label>患者姓名</label>
                <input type="text" value="${patient.name}" disabled style="background: #f5f5f5;">
            </div>
            <div class="form-group">
                <label>诊断信息</label>
                <textarea id="diagnosisInput" style="width: 100%; min-height: 100px; padding: 10px; border: 1px solid #ddd; border-radius: 4px; font-size: 14px;" placeholder="请输入诊断信息...">${patient.diagnosis || ''}</textarea>
            </div>
            <div class="form-group">
                <label>放疗部位</label>
                <input type="text" id="bodyPartInput" value="${patient.bodyPart || ''}" style="width: 100%; padding: 10px; border: 1px solid #ddd; border-radius: 4px; font-size: 14px;" placeholder="请输入放疗部位">
            </div>
            <div class="form-group">
                <label>医嘱</label>
                <textarea id="medicalAdviceInput" style="width: 100%; min-height: 80px; padding: 10px; border: 1px solid #ddd; border-radius: 4px; font-size: 14px;" placeholder="请输入医嘱...">${patient.medicalAdvice || ''}</textarea>
            </div>
            <div style="display: flex; gap: 10px; margin-top: 20px;">
                <button type="submit" class="btn-submit" style="flex: 1;">保存</button>
                <button type="button" onclick="showPatientDetail('${patientId}')" class="btn-submit" style="flex: 1; background: #666;">取消</button>
            </div>
        </form>
    `;
    
    system.showModal(content);
    
    setTimeout(() => {
        const form = document.getElementById('diagnosisForm');
        if (form) {
            form.onsubmit = async (e) => {
                e.preventDefault();
                
                const diagnosis = document.getElementById('diagnosisInput').value.trim();
                const bodyPart = document.getElementById('bodyPartInput').value.trim();
                const medicalAdvice = document.getElementById('medicalAdviceInput').value.trim();
                
                patient.diagnosis = diagnosis;
                patient.bodyPart = bodyPart;
                patient.medicalAdvice = medicalAdvice;
                
                try {
                    const { error } = await system.db.update('patients', patient.id, {
                        diagnosis: diagnosis,
                        bodypart: bodyPart,
                        medicaladvice: medicalAdvice
                    });
                    
                    if (error) {
                        console.error('保存失败:', error);
                    }
                    
                    system.quickSave(['patients']);
                    showPatientDetail(patientId);
                    
                } catch (err) {
                    console.error('保存出错:', err);
                    system.quickSave(['patients']);
                    showPatientDetail(patientId);
                }
            };
        }
    }, 100);
}

function showPatientLogin() {
    const content = `
        <h2>患者登录</h2>
        <form id="patientLoginForm">
            <div class="form-group">
                <label>手机号</label>
                <input type="tel" id="patientPhone" required pattern="[0-9]{11}" placeholder="请输入11位手机号">
            </div>
            <button type="submit" class="btn-submit">查询</button>
        </form>
    `;
    system.showModal(content);

    setTimeout(() => {
        const form = document.getElementById('patientLoginForm');
        if (form) {
            form.addEventListener('submit', (e) => {
                e.preventDefault();
                const phone = document.getElementById('patientPhone').value.trim();
                console.log('输入的手机号:', phone);
                console.log('所有患者:', system.patients.map(p => ({ name: p.name, phone: p.phone })));
                const patient = system.patients.find(p => String(p.phone).trim() === phone);
                console.log('找到的患者:', patient);
                
                if (!patient) {
                    alert('未找到该手机号的患者信息，请检查后重试。');
                    return;
                }
                
                showPatientSchedule(patient);
            });
        }
    }, 100);
}

async function showPatientSchedule(patient) {
    const schedule = system.schedules.find(s => s.patientId === patient.id);
    const plan = schedule ? system.plans.find(p => p.id === schedule.planId) : null;
    
    const patientCommunications = system.communicationRecords.filter(c => c.patientId === patient.id);
    const unreadNotifications = patientCommunications.filter(c => c.status === '未读');
    
    let scheduleHTML = '';
    if (schedule) {
        scheduleHTML = `
            <div class="info-card">
                <h3>治疗计划信息</h3>
                <div class="info-row">
                    <span class="info-label">计划ID:</span>
                    <span class="info-value">${plan?.id || '无'}</span>
                </div>
                <div class="info-row">
                    <span class="info-label">总次数:</span>
                    <span class="info-value">${schedule.totalFractions} 次</span>
                </div>
                <div class="info-row">
                    <span class="info-label">已完成:</span>
                    <span class="info-value">${schedule.completedFractions} 次</span>
                </div>
                <div class="info-row">
                    <span class="info-label">开始日期:</span>
                    <span class="info-value">${schedule.startDate}</span>
                </div>
                <div class="info-row">
                    <span class="info-label">包含周末:</span>
                    <span class="info-value">${schedule.includeWeekend ? '是' : '否'}</span>
                </div>
            </div>
        `;
    } else {
        scheduleHTML = `
            <div class="alert alert-info">暂无治疗计划，请等待医生安排。</div>
        `;
    }
    
    let notificationHTML = '';
    if (patientCommunications.length > 0) {
        notificationHTML = patientCommunications.map(c => {
            let date = '未知时间';
            if (c.created_at) {
                const d = new Date(c.created_at);
                date = d.toLocaleDateString('zh-CN') + ' ' + d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
            }
            return `
            <div class="info-row" style="border-bottom:1px solid #eee; padding: 10px 0;">
                <span class="info-label">${date}</span>
                <span class="info-value" style="color: red; font-weight: bold;">${c.content}</span>
            </div>
        `}).join('');
    } else {
        notificationHTML = `<div class="alert alert-info">暂无治疗通知</div>`;
    }
    
    let alertHTML = '';
    if (unreadNotifications.length > 0) {
        const latestNotification = unreadNotifications[unreadNotifications.length - 1];
        let date = '未知时间';
        if (latestNotification.created_at) {
            const d = new Date(latestNotification.created_at);
            date = d.toLocaleDateString('zh-CN') + ' ' + d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
        }
        alertHTML = `
            <div id="patientAlert" style="background: #ffebee; border: 3px solid #f44336; border-radius: 10px; padding: 20px; margin-bottom: 20px; text-align: center; animation: pulse 1s infinite;">
                <h2 style="color: #f44336; margin: 0 0 10px 0; font-size: 28px;">${latestNotification.content}</h2>
                <p style="color: #666; margin: 0;">${date}</p>
            </div>
            <style>
                @keyframes pulse {
                    0% { transform: scale(1); }
                    50% { transform: scale(1.02); }
                    100% { transform: scale(1); }
                }
            </style>
        `;
        
        // 只更新通知状态为已读
        unreadNotifications.forEach(c => c.status = '已读');
        
        // 异步更新云端通知状态
        try {
            const db = window.db;
            if (db && db.communications) {
                for (const notification of unreadNotifications) {
                    try {
                        await db.communications.update(notification.id, { status: '已读' });
                    } catch (e) {
                        console.warn('更新通知状态失败:', notification.id);
                    }
                }
            }
        } catch (error) {
            console.error('更新通知状态失败:', error);
        }
    }
    
    let content = `
        <h2>患者信息 - ${patient.name}</h2>
        ${alertHTML}
        <div class="info-card">
            <div class="info-row">
                <span class="info-label">患者ID:</span>
                <span class="info-value">${patient.id}</span>
            </div>
            <div class="info-row">
                <span class="info-label">年龄:</span>
                <span class="info-value">${patient.age} 岁</span>
            </div>
            <div class="info-row">
                <span class="info-label">放疗部位:</span>
                <span class="info-value">${patient.radiotherapySite || '未设置'}</span>
            </div>
            <div class="info-row">
                <span class="info-label">状态:</span>
                <span class="info-value"><span class="status-badge status-${patient.status === '治疗完成' ? 'completed' : 'inprogress'}">${patient.status}</span></span>
            </div>
            ${patient.appointmentTime ? `
            <div class="info-row" style="background: #e8f5e9; padding: 10px; border-radius: 8px; margin-top: 10px;">
                <span class="info-label" style="color: #2e7d32; font-weight: bold;">📅 预约时间:</span>
                <span class="info-value" style="color: #2e7d32; font-weight: bold; font-size: 16px;">${patient.appointmentTime}</span>
            </div>
            ${patient.appointmentNote ? `
            <div class="info-row" style="background: #fff3e0; padding: 8px; border-radius: 4px; margin-top: 5px;">
                <span class="info-label">备注:</span>
                <span class="info-value">${patient.appointmentNote}</span>
            </div>
            ` : ''}
            ` : ''}
        </div>
        ${scheduleHTML}
        
        <div class="info-card">
            <h3>医生消息 (${patientCommunications.filter(c => c.sender === '医生' && new Date(c.created_at) >= new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)).length}条，近7天)</h3>
            ${(() => {
                const now = new Date();
                const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
                const recentMessages = patientCommunications.filter(c => {
                    if (c.sender !== '医生') return false;
                    const msgDate = new Date(c.created_at || c.creationDate);
                    return msgDate >= sevenDaysAgo;
                });
                
                return recentMessages.length > 0 
                    ? recentMessages.map(c => {
                        let date = '未知时间';
                        if (c.created_at) {
                            const d = new Date(c.created_at);
                            date = d.toLocaleDateString('zh-CN') + ' ' + d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
                        }
                        return `
                        <div class="info-card" style="background: ${c.isVoice ? '#fff3e0' : '#e3f2fd'}; margin-bottom: 10px; border-left: 4px solid ${c.isVoice ? '#ff9800' : '#2196F3'};">
                            <div style="display: flex; justify-content: space-between; margin-bottom: 5px;">
                                <span style="font-weight: bold; color: #1565c0;">
                                    ${c.isVoice ? '🔊 语音通知' : '💬 ' + (c.type || '消息')}
                                </span>
                                <span style="color: #666; font-size: 12px;">${date}</span>
                            </div>
                            <p style="margin: 5px 0; color: #333;">${c.content}</p>
                        </div>
                    `}).join('')
                    : '<div class="alert alert-info">暂无医生消息（近7天）</div>';
            })()}
        </div>
        
        <div class="info-card" style="background: #f1f8e9;">
            <h3>协调员消息 (${patientCommunications.filter(c => c.sender === '协调员' && new Date(c.created_at) >= new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)).length}条，近7天)</h3>
            ${(() => {
                const now = new Date();
                const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
                const recentMessages = patientCommunications.filter(c => {
                    if (c.sender !== '协调员') return false;
                    const msgDate = new Date(c.created_at || c.creationDate);
                    return msgDate >= sevenDaysAgo;
                });
                
                return recentMessages.length > 0 
                    ? recentMessages.map(c => {
                        let date = '未知时间';
                        if (c.created_at) {
                            const d = new Date(c.created_at);
                            date = d.toLocaleDateString('zh-CN') + ' ' + d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
                        }
                        return `
                        <div class="info-card" style="background: ${c.isVoice ? '#fff3e0' : '#e8f5e9'}; margin-bottom: 10px; border-left: 4px solid ${c.isVoice ? '#ff9800' : '#4CAF50'};">
                            <div style="display: flex; justify-content: space-between; margin-bottom: 5px;">
                                <span style="font-weight: bold; color: #2e7d32;">
                                    ${c.isVoice ? '🔊 语音通知' : '💬 ' + (c.type || '消息')}
                                </span>
                                <span style="color: #666; font-size: 12px;">${date}</span>
                            </div>
                            <p style="margin: 5px 0; color: #333;">${c.content}</p>
                        </div>
                    `}).join('')
                    : '<div class="alert alert-info">暂无协调员消息（近7天）</div>';
            })()}
        </div>
        
        <div class="info-card" style="background: #e8f5e9;">
            <h3>💬 发送消息给医生</h3>
            <form id="patientMessageForm">
                <div class="form-group">
                    <label>消息类型</label>
                    <select id="patientMessageType">
                        <option value="咨询">病情咨询</option>
                        <option value="预约">预约请求</option>
                        <option value="反馈">治疗反馈</option>
                        <option value="疑问">疑问解答</option>
                        <option value="其他">其他</option>
                    </select>
                </div>
                <div class="form-group">
                    <label>消息内容</label>
                    <textarea id="patientMessageContent" required placeholder="请输入您想对医生说的话..."></textarea>
                </div>
                <button type="submit" class="btn-submit" style="background: #4CAF50;">
                    📤 发送给医生
                </button>
            </form>
        </div>
        
        <div class="info-card" style="background: #f1f8e9;">
            <h3>💬 发送消息给协调员</h3>
            <form id="patientCoordinatorMessageForm">
                <div class="form-group">
                    <label>消息类型</label>
                    <select id="patientCoordinatorMessageType">
                        <option value="预约咨询">预约咨询</option>
                        <option value="时间调整">时间调整</option>
                        <option value="治疗反馈">治疗反馈</option>
                        <option value="问题咨询">问题咨询</option>
                        <option value="其他">其他</option>
                    </select>
                </div>
                <div class="form-group">
                    <label>消息内容</label>
                    <textarea id="patientCoordinatorMessageContent" required placeholder="请输入您想对协调员说的话..."></textarea>
                </div>
                <button type="submit" class="btn-submit" style="background: #FF9800;">
                    📤 发送给协调员
                </button>
            </form>
        </div>
        
        <div class="info-card">
            <h3>我发送的消息 (${(() => {
                const now = new Date();
                const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
                return patientCommunications.filter(c => {
                    if (c.sender !== '患者') return false;
                    const msgDate = new Date(c.created_at || c.creationDate);
                    return msgDate >= sevenDaysAgo;
                }).length;
            })()}条，近7天)</h3>
            ${(() => {
                const now = new Date();
                const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
                const recentMessages = patientCommunications.filter(c => {
                    if (c.sender !== '患者') return false;
                    const msgDate = new Date(c.created_at || c.creationDate);
                    return msgDate >= sevenDaysAgo;
                });
                
                return recentMessages.length > 0 
                    ? recentMessages.map(c => {
                        let date = '未知时间';
                        if (c.created_at) {
                            const d = new Date(c.created_at);
                            date = d.toLocaleDateString('zh-CN') + ' ' + d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
                        }
                        return `
                        <div class="info-card" style="background: #f5f5f5; margin-bottom: 10px; border-left: 4px solid #4CAF50;">
                            <div style="display: flex; justify-content: space-between; margin-bottom: 5px;">
                                <span style="font-weight: bold; color: #4CAF50;">
                                    📤 ${c.type || '消息'}
                                </span>
                                <span style="color: #666; font-size: 12px;">${date}</span>
                            </div>
                            <p style="margin: 5px 0; color: #333;">${c.content}</p>
                            ${c.reply ? `
                                <div style="margin-top: 10px; padding: 10px; background: #e3f2fd; border-radius: 5px;">
                                    <span style="font-weight: bold; color: #1565c0;">👨‍⚕️ 医生回复:</span>
                                    <p style="margin: 5px 0; color: #333;">${c.reply}</p>
                                </div>
                            ` : ''}
                        </div>
                    `}).join('')
                    : '<div class="alert alert-info">暂无发送记录（近7天）</div>';
            })()}
        </div>
        
        <div class="info-card">
            <h3>治疗通知</h3>
            ${notificationHTML}
        </div>
    `;
    
    system.showModal(content);
    
    document.getElementById('patientMessageForm').addEventListener('submit', (e) => {
        e.preventDefault();
        
        const message = {
            id: system.generateId('PM'),
            patientId: patient.id,
            patientName: patient.name,
            type: document.getElementById('patientMessageType').value,
            content: document.getElementById('patientMessageContent').value,
            sender: '患者',
            receiver: '医生',
            status: '待回复',
            creationDate: new Date().toISOString().split('T')[0],
            created_at: new Date().toISOString()
        };
        
        system.communicationRecords.push(message);
        system.quickSave(['communicationRecords']);
        
        alert('消息已发送给医生，请等待回复');
        showPatientSchedule(patient);
    });
    
    document.getElementById('patientCoordinatorMessageForm').addEventListener('submit', (e) => {
        e.preventDefault();
        
        const message = {
            id: system.generateId('PCM'),
            patientId: patient.id,
            patientName: patient.name,
            type: document.getElementById('patientCoordinatorMessageType').value,
            content: document.getElementById('patientCoordinatorMessageContent').value,
            sender: '患者',
            receiver: '协调员',
            status: '待回复',
            creationDate: new Date().toISOString().split('T')[0],
            created_at: new Date().toISOString()
        };
        
        system.communicationRecords.push(message);
        system.quickSave(['communicationRecords']);
        
        alert('消息已发送给协调员，请等待回复');
        showPatientSchedule(patient);
    });
    
    if (unreadNotifications.length > 0) {
        const latestNotification = unreadNotifications[unreadNotifications.length - 1];
        setTimeout(() => {
            playVoiceNotification(latestNotification.content);
        }, 500);
    }
}

function showUserManagement() {
    const users = system.users || [];
    
    const roleNames = {
        'doctor': '医生',
        'physicist': '物理师',
        'nurse': '护士',
        'technician': '技师',
        'cashier': '收费员',
        'coordinator': '协调员'
    };
    
    let userListHtml = '';
    if (users.length > 0) {
        userListHtml = users.map(u => `
            <div class="info-card" style="padding: 15px; margin-bottom: 10px;">
                <div style="display: flex; justify-content: space-between; align-items: center;">
                    <div>
                        <h3 style="margin: 0;">${u.username}</h3>
                        <p style="color: #666; margin: 5px 0;">角色: ${roleNames[u.role] || u.role}</p>
                    </div>
                    <div style="display: flex; gap: 10px;">
                        <button class="action-btn" style="background: #FF9800;" onclick="editUserPassword('${u.id}')">修改密码</button>
                        <button class="action-btn" style="background: #f44336;" onclick="deleteUser('${u.id}')">删除</button>
                    </div>
                </div>
            </div>
        `).join('');
    } else {
        userListHtml = '<div class="alert alert-info">暂无用户数据</div>';
    }
    
    const content = `
        <h2>👥 用户管理</h2>
        
        <div class="info-card" style="margin-bottom: 20px; background: #e8f5e9;">
            <h3>➕ 添加新用户</h3>
            <form id="addUserForm">
                <div class="form-group">
                    <label>用户名</label>
                    <input type="text" id="newUsername" required placeholder="请输入用户名">
                </div>
                <div class="form-group">
                    <label>密码</label>
                    <input type="password" id="newPassword" required placeholder="请输入密码">
                </div>
                <div class="form-group">
                    <label>角色</label>
                    <select id="newUserRole" required>
                        <option value="">请选择角色</option>
                        <option value="doctor">医生</option>
                        <option value="physicist">物理师</option>
                        <option value="nurse">护士</option>
                        <option value="technician">技师</option>
                        <option value="cashier">收费员</option>
                        <option value="coordinator">协调员</option>
                    </select>
                </div>
                <button type="submit" class="btn-submit" style="background: #4CAF50;">添加用户</button>
            </form>
        </div>
        
        <div class="info-card">
            <h3>📋 现有用户 (${users.length}人)</h3>
            ${userListHtml}
        </div>
    `;
    system.showModal(content);
    
    document.getElementById('addUserForm').addEventListener('submit', (e) => {
        e.preventDefault();
        
        const username = document.getElementById('newUsername').value.trim();
        const password = document.getElementById('newPassword').value;
        const role = document.getElementById('newUserRole').value;
        
        if (users.find(u => u.username === username)) {
            alert('用户名已存在，请使用其他用户名');
            return;
        }
        
        const newUser = {
            id: system.generateId('U'),
            username: username,
            password: password,
            role: role,
            first_login: true,
            created_at: new Date().toISOString()
        };
        
        system.users.push(newUser);
        system.quickSave(['users']);
        
        (async () => {
            try {
                const db = window.db;
                if (db && db.users) {
                    await db.users.create({
                        id: newUser.id,
                        username: newUser.username,
                        password: newUser.password,
                        role: newUser.role,
                        first_login: true,
                        created_at: newUser.created_at
                    });
                    console.log('用户已同步到云端');
                }
            } catch (err) {
                console.error('同步用户到云端失败:', err);
            }
        })();
        
        showUserManagement();
    });
}

function editUserPassword(userId) {
    const user = system.users.find(u => u.id === userId);
    if (!user) return;
    
    const roleNames = {
        'doctor': '医生',
        'physicist': '物理师',
        'nurse': '护士',
        'technician': '技师',
        'cashier': '收费员',
        'coordinator': '协调员'
    };
    
    const content = `
        <h2>修改密码 - ${user.username}</h2>
        <div class="info-card">
            <p><strong>用户名:</strong> ${user.username}</p>
            <p><strong>角色:</strong> ${roleNames[user.role] || user.role}</p>
        </div>
        <form id="editPasswordForm">
            <div class="form-group">
                <label>新密码</label>
                <input type="password" id="editNewPassword" required placeholder="请输入新密码">
            </div>
            <div class="form-group">
                <label>确认密码</label>
                <input type="password" id="editConfirmPassword" required placeholder="请再次输入新密码">
            </div>
            <button type="submit" class="btn-submit">保存</button>
        </form>
    `;
    system.showModal(content);
    
    document.getElementById('editPasswordForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const newPassword = document.getElementById('editNewPassword').value;
        const confirmPassword = document.getElementById('editConfirmPassword').value;
        
        if (newPassword !== confirmPassword) {
            alert('两次输入的密码不一致');
            return;
        }
        
        user.password = newPassword;
        system.quickSave(['users']);
        
        try {
            const db = window.db;
            if (db && db.users) {
                await db.users.update(userId, { password: newPassword });
                console.log('密码已同步到云端');
            }
        } catch (err) {
            console.error('同步密码到云端失败:', err);
        }
        
        alert('密码已更新');
        showUserManagement();
    });
}

function deleteUser(userId) {
    const user = system.users.find(u => u.id === userId);
    if (!user) return;
    
    if (!confirm(`确定要删除用户 "${user.username}" 吗？此操作不可恢复。`)) {
        return;
    }
    
    system.users = system.users.filter(u => u.id !== userId);
    system.quickSave(['users']);
    
    (async () => {
        try {
            const db = window.db;
            if (db && db.users) {
                await db.users.delete(userId);
                console.log('用户已从云端删除');
            }
        } catch (err) {
            console.error('从云端删除用户失败:', err);
        }
    })();
    
    showUserManagement();
}

function showPatientManagement() {
    const patients = system.patients;
    
    let patientListHtml = '';
    if (patients.length > 0) {
        patientListHtml = patients.map(p => `
            <div class="info-card" style="padding: 15px; margin-bottom: 10px;">
                <div style="display: flex; justify-content: space-between; align-items: center;">
                    <div>
                        <h3 style="margin: 0;">${p.name} (${p.id})</h3>
                        <p style="color: #666; margin: 5px 0;">状态: ${p.status} | 手机: ${p.phone || '-'}</p>
                    </div>
                    <button class="action-btn" style="background: #f44336;" onclick="deletePatient('${p.id}')">删除</button>
                </div>
            </div>
        `).join('');
    } else {
        patientListHtml = '<div class="alert alert-info">暂无患者数据</div>';
    }
    
    const content = `
        <h2>🏥 患者管理</h2>
        <div class="alert alert-warning" style="background: #fff3e0; border-color: #ff9800;">
            <strong>⚠️ 警告:</strong> 删除患者将同时删除该患者的所有相关数据（计划、排程、治疗记录等），此操作不可恢复！
        </div>
        
        <div class="info-card">
            <h3>📋 患者列表 (${patients.length}人)</h3>
            <div style="max-height: 400px; overflow-y: auto;">
                ${patientListHtml}
            </div>
        </div>
    `;
    system.showModal(content);
}

function deletePatient(patientId) {
    const patient = system.patients.find(p => p.id === patientId);
    if (!patient) return;
    
    if (!confirm(`确定要删除患者 "${patient.name}" 吗？\n\n这将同时删除：\n- 患者基本信息\n- 治疗计划\n- 排程信息\n- 治疗记录\n- 沟通记录\n\n此操作不可恢复！`)) {
        return;
    }
    
    system.patients = system.patients.filter(p => p.id !== patientId);
    system.plans = system.plans.filter(pl => pl.patientId !== patientId);
    system.schedules = system.schedules.filter(s => s.patientId !== patientId);
    system.treatmentRecords = (system.treatmentRecords || []).filter(tr => tr.patientId !== patientId);
    system.communicationRecords = system.communicationRecords.filter(cr => cr.patientId !== patientId);
    
    system.quickSave(['patients', 'plans', 'schedules', 'treatmentRecords', 'communicationRecords']);
    
    alert(`患者 "${patient.name}" 已删除`);
    showPatientManagement();
}

function showSystemSettings() {
    const content = `
        <h2>⚙️ 系统设置</h2>
        
        <div class="info-card" style="margin-bottom: 20px;">
            <h3>📊 数据统计</h3>
            <div class="info-row">
                <span class="info-label">患者总数:</span>
                <span class="info-value">${system.patients.length}</span>
            </div>
            <div class="info-row">
                <span class="info-label">计划总数:</span>
                <span class="info-value">${system.plans.length}</span>
            </div>
            <div class="info-row">
                <span class="info-label">排程总数:</span>
                <span class="info-value">${system.schedules.length}</span>
            </div>
            <div class="info-row">
                <span class="info-label">治疗记录:</span>
                <span class="info-value">${(system.treatmentRecords || []).length}</span>
            </div>
            <div class="info-row">
                <span class="info-label">沟通记录:</span>
                <span class="info-value">${system.communicationRecords.length}</span>
            </div>
            <div class="info-row">
                <span class="info-label">用户数量:</span>
                <span class="info-value">${(system.users || []).length}</span>
            </div>
        </div>
        
        <div class="info-card" style="margin-bottom: 20px;">
            <h3>🔐 重置所有用户密码</h3>
            <p style="color: #666; margin-bottom: 15px;">将所有用户的密码重置为 "123456"</p>
            <button class="action-btn" style="background: #FF9800;" onclick="resetAllPasswords()">重置所有密码</button>
        </div>
        
        <div class="info-card" style="background: #ffebee;">
            <h3>🗑️ 清空数据</h3>
            <p style="color: #666; margin-bottom: 15px;">清空所有患者数据（保留用户数据）</p>
            <button class="action-btn" style="background: #f44336;" onclick="clearAllPatientData()">清空患者数据</button>
        </div>
    `;
    system.showModal(content);
}

function resetAllPasswords() {
    if (!confirm('确定要将所有用户的密码重置为 "123456" 吗？')) {
        return;
    }
    
    system.users.forEach(u => {
        u.password = '123456';
    });
    
    system.quickSave(['users']);
    
    alert('所有用户密码已重置为 "123456"');
    showSystemSettings();
}

function clearAllPatientData() {
    if (!confirm('确定要清空所有患者数据吗？\n\n此操作将删除：\n- 所有患者信息\n- 所有治疗计划\n- 所有排程信息\n- 所有治疗记录\n- 所有沟通记录\n\n此操作不可恢复！')) {
        return;
    }
    
    if (!confirm('再次确认：您真的要清空所有患者数据吗？此操作不可恢复！')) {
        return;
    }
    
    system.patients = [];
    system.plans = [];
    system.schedules = [];
    system.treatmentRecords = [];
    system.communicationRecords = [];
    
    system.quickSave(['patients', 'plans', 'schedules', 'treatmentRecords', 'communicationRecords']);
    
    alert('所有患者数据已清空');
    showSystemSettings();
}

console.log('app.js加载完成');
console.log('showPatientRegistration函数存在:', typeof showPatientRegistration !== 'undefined');
console.log('showTargetArea函数存在:', typeof showTargetArea !== 'undefined');
console.log('showPlanApproval函数存在:', typeof showPlanApproval !== 'undefined');