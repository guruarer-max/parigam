# Chat Friends Filter - Troubleshooting Guide

## Quick Diagnostics

### Problem 1: Friends List is Empty
**Symptoms**: Chat page shows "No friends yet" but friends should exist

**Diagnosis Steps**:
1. Check server logs: `Successfully loaded 0 friends for user X`
2. Check database: Do friend records exist?
   ```sql
   SELECT COUNT(*) FROM friend WHERE userId1 = YOUR_ID OR userId2 = YOUR_ID;
   ```
3. Are the users actually in the user table?
   ```sql
   SELECT * FROM friend WHERE userId1 = YOUR_ID OR userId2 = YOUR_ID;
   ```

**Solutions**:
- ✅ Add a friend first via friends page
- ✅ Check if friend records exist in DB
- ✅ Verify both users exist in user table
- ✅ Check for warnings: "Orphaned friend record found"

---

### Problem 2: "Orphaned friend record found" Warning

**What it means**: A friendship exists but one of the users is missing or deleted

**Example**:
```
console.warn('Orphaned friend record found: id=3, userId1=1, userId2=999')
```
Friend ID 3 has userId2=999, but user 999 doesn't exist in database

**Fix**:
```sql
-- Option 1: Delete the orphaned friendship
DELETE FROM friend WHERE id = 3;

-- Option 2: Delete all orphaned friendships at once
DELETE FROM friend WHERE userId1 NOT IN (SELECT id FROM user) 
                      OR userId2 NOT IN (SELECT id FROM user);

-- Verify fix
SELECT * FROM friend WHERE userId1 NOT IN (SELECT id FROM user) 
                        OR userId2 NOT IN (SELECT id FROM user);
```

---

### Problem 3: "Incomplete user data for friend" Warning

**What it means**: Friend user exists but is missing name or email

**Example**:
```
console.warn('Incomplete user data for friend: id=5, name=undefined, email=test@example.com')
```
User with ID in friend record has NULL name

**Fix**:
```sql
-- Find users with missing data
SELECT * FROM user WHERE name IS NULL OR email IS NULL;

-- Update missing names
UPDATE user SET name = 'Unknown User' WHERE name IS NULL;

-- Update missing emails
UPDATE user SET email = 'unknown@example.com' WHERE email IS NULL;
```

---

### Problem 4: Friends Showing in Wrong Order

**Symptom**: Friends list doesn't show most recent first

**Cause**: Missing ORDER BY or wrong ordering

**Check**: Server logs should show date ordering
```
console.log('Successfully loaded 3 friends for user 1')
```

**Verify in Database**:
```sql
SELECT * FROM friend 
WHERE userId1 = 1 OR userId2 = 1 
ORDER BY createdAt DESC;
```

**Should see**: Most recent friends first

---

### Problem 5: Friends Appearing Multiple Times

**Symptom**: Same friend shows twice in list

**Cause**: Rare - usually indicates duplicate friend records

**Check**:
```sql
-- Find duplicate friendships
SELECT userId1, userId2, COUNT(*) 
FROM friend 
GROUP BY userId1, userId2 
HAVING COUNT(*) > 1;
```

**Fix**: Delete duplicate records
```sql
-- Find and delete duplicates (keep first one)
DELETE FROM friend 
WHERE id NOT IN (
  SELECT MIN(id) 
  FROM friend 
  GROUP BY LEAST(userId1, userId2), GREATEST(userId1, userId2)
);
```

---

### Problem 6: Chat Page Crashes/500 Error

**Check Server Logs**:
1. Look for SQL errors
2. Look for "Error loading chat:" message
3. Check for missing table relationships

**Common Issues**:
```
Error: relation "user" does not exist
→ Fix: Run database migrations

Error: foreign key constraint failed
→ Fix: Ensure user IDs in friend table exist

Error: Cannot read property 'name' of undefined
→ Fix: Check for incomplete user data (Problem 3)
```

---

## Database Health Check

Run this comprehensive check:

```sql
-- 1. Count friends
SELECT COUNT(*) as total_friendships FROM friend;

-- 2. Find orphaned friendships
SELECT COUNT(*) as orphaned_records
FROM friend f
WHERE NOT EXISTS (SELECT 1 FROM user WHERE id = f.userId1)
   OR NOT EXISTS (SELECT 1 FROM user WHERE id = f.userId2);

-- 3. Find users with incomplete data
SELECT COUNT(*) as incomplete_users
FROM user 
WHERE name IS NULL OR email IS NULL;

-- 4. Find duplicate friendships
SELECT COUNT(*) as duplicates
FROM (
  SELECT userId1, userId2, COUNT(*) 
  FROM friend 
  GROUP BY userId1, userId2 
  HAVING COUNT(*) > 1
) t;

-- 5. Sample a user's friendships
SELECT 
  f.id,
  f.userId1,
  u1.name as user1_name,
  f.userId2,
  u2.name as user2_name,
  f.createdAt
FROM friend f
LEFT JOIN user u1 ON f.userId1 = u1.id
LEFT JOIN user u2 ON f.userId2 = u2.id
WHERE f.userId1 = 1 OR f.userId2 = 1
ORDER BY f.createdAt DESC
LIMIT 5;
```

**All should return 0 except query 5** (unless you have data issues)

---

## Server Log Interpretation

### ✅ Healthy Logs
```
Friendships found: 3
Friendships data: [...]  // All users have names and emails
Successfully loaded 3 friends for user 1
```

### ⚠️ Warning Logs (Data Issues)
```
Friendships found: 4
Orphaned friend record found: id=7, userId1=10, userId2=999
Incomplete user data for friend: id=5, name=undefined, email=...
Successfully loaded 2 friends for user 1
// Note: Loaded 2 instead of 4 because 2 were filtered out
```

### ❌ Error Logs (Critical Issues)
```
Error loading chat: Cannot read property 'user1' of undefined
Error loading chat: relation "friend" does not exist
Error loading chat: foreign key constraint violation
```

---

## Testing After Fix

### Step 1: Restart Server
```bash
# Kill current server
# Clear database cache if any
npm start
```

### Step 2: Monitor Logs
Open VS Code terminal and watch for the success message

### Step 3: Test Chat Page
```
1. Go to http://localhost:3000/chat
2. Check browser console (F12) - should be no errors
3. Check server console - should see log messages
4. Friends should appear if they exist
```

### Step 4: Verify Data Integrity
Run the database health check above

---

## Common Questions

**Q: Why INNER JOIN instead of LEFT JOIN?**
A: INNER JOIN ensures both users in a friendship exist. LEFT JOIN would include broken friendships with NULL user data.

**Q: What if I see no log messages?**
A: Might mean:
- Page didn't load (check URL)
- Server crashed (check error logs)
- Session not valid (log in again)
- User doesn't exist (check user ID)

**Q: Can I have NULL names/emails?**
A: The fix now prevents this from rendering. But ideally, update your DB so all users have complete data.

**Q: How often are the logs printed?**
A: Every time someone visits `/chat`. Not on page refresh if cached.

**Q: Should I delete orphaned records?**
A: Yes, clean them up. They're broken and take up space.

---

## Performance Tips

If you have many friends:

```sql
-- Add indexes for faster queries
CREATE INDEX idx_friend_userId1 ON friend(userId1);
CREATE INDEX idx_friend_userId2 ON friend(userId2);
CREATE INDEX idx_friend_createdAt ON friend(createdAt DESC);

-- Check if indexes exist
SELECT * FROM pg_indexes WHERE tablename = 'friend';
```

---

## Escalation Path

If you're still seeing issues:

1. **Collect logs**: Screenshot console output
2. **Check DB**: Run health check queries above
3. **Test endpoint**: Use debug endpoint from [CHAT_FRIENDS_FILTER_TESTING.md](CHAT_FRIENDS_FILTER_TESTING.md)
4. **Inspect SQL**: See actual query at `/api/debug/chat-friends/{userId}`
5. **Review**: Compare with [CHAT_FRIENDS_FILTER_DEBUG.md](CHAT_FRIENDS_FILTER_DEBUG.md)

---

## Quick Reference Commands

```bash
# View server logs in real-time
npm start

# Stop server
Ctrl+C

# Check database
psql -d your_database

# Restart with fresh logs
npm start 2>&1 | grep -i "friend\|chat\|warn\|error"
```

```sql
-- Quick database checks
SELECT COUNT(*) FROM friend;
SELECT COUNT(*) FROM user;
SELECT * FROM friend WHERE userId1 = :id OR userId2 = :id;
```

---

## When to Seek Help

- ❌ Server error 500 on /chat
- ❌ Multiple warnings in logs
- ❌ Friends not loading consistently
- ❌ Crashes when accessing chat

Use this guide to diagnose, then reference the main debug guide if needed.
