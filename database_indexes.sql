-- 放疗流程管理系统 - 数据库索引优化
-- 请在 Supabase 控制台的 SQL Editor 中执行此脚本

-- 患者表索引
CREATE INDEX IF NOT EXISTS idx_patients_status ON patients(status);
CREATE INDEX IF NOT EXISTS idx_patients_phone ON patients(phone);

-- 计划表索引
CREATE INDEX IF NOT EXISTS idx_plans_status ON plans(status);

-- 排程表索引
CREATE INDEX IF NOT EXISTS idx_schedules_status ON schedules(status);

-- 用户表索引
CREATE INDEX IF NOT EXISTS idx_users_username ON users(username);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);

-- 查看已创建的索引
SELECT 
    schemaname,
    tablename,
    indexname
FROM pg_indexes
WHERE schemaname = 'public'
ORDER BY tablename, indexname;
