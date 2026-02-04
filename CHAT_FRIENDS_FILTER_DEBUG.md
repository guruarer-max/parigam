# Chat Friends Filter - SQL Query Debug Guide

## Problem Analysis

The friends filter in the chat page uses a SQL query to fetch established friendships and their related users. The current implementation has several potential issues.

---

## Current Query (Lines 651-658 in src/index.ts)

```typescript
const friendships = await friendRepo
  .createQueryBuilder('friend')
  .leftJoinAndSelect('friend.user1', 'user1')
  .leftJoinAndSelect('friend.user2', 'user2')
  .where('friend.userId1 = :userId OR friend.userId2 = :userId', { userId })
  .getMany();
```

### Equivalent SQL Generated:
```sql
SELECT 
  friend.*, 
  user1.*, 
  user2.* 
FROM friend
LEFT JOIN user user1 ON friend.userId1 = user1.id
LEFT JOIN user user2 ON friend.userId2 = user2.id
WHERE friend.userId1 = :userId OR friend.userId2 = :userId
```

---

## Issues Found

### Issue 1: Missing Order By
**Problem**: Results are not consistently ordered, making debugging harder
**Impact**: Unpredictable friend list order
**Fix**: Add `.orderBy('friend.createdAt', 'DESC')`

### Issue 2: No Null Checks Before Mapping
**Problem**: If `user1` or `user2` is missing from DB, the map function returns `null`
**Code** (lines 662-673):
```typescript
const friends = friendships.map((f: any) => {
  const friendUser = f.userId1 === userId ? f.user2 : f.user1;
  if (!friendUser) {
    return null;  // ← Returns null, then filtered out
  }
  return {
    id: friendUser.id,
    name: friendUser.name,
    email: friendUser.email
  };
}).filter((f: any) => f !== null);
```
**Impact**: Silent failures - if a user is deleted, the friendship becomes broken and silently disappears

### Issue 3: No Validation of Relationship Integrity
**Problem**: No check if both sides of the friendship are valid
**Risk**: Orphaned friend records can cause issues

### Issue 4: Missing Defensive Checks
**Problem**: No validation that `friendUser.name` and `friendUser.email` exist
**Impact**: Could pass `undefined` to template, causing rendering issues

---

## Debugging Steps

### Step 1: Enable SQL Logging
Add to your database configuration in your connection setup:
```typescript
logging: ['query', 'error']
```

Then check the actual SQL generated in console logs.

### Step 2: Test Query Directly
```typescript
// Add this temporary debug endpoint
app.get('/api/debug/friendships', async (req, res) => {
  const userId = req.session.userId;
  
  // Raw query to see actual DB state
  const rawFriendships = await friendRepo.query(
    `SELECT f.*, u1.name as user1_name, u2.name as user2_name 
     FROM friend f 
     LEFT JOIN user u1 ON f.userId1 = u1.id 
     LEFT JOIN user u2 ON f.userId2 = u2.id 
     WHERE f.userId1 = $1 OR f.userId2 = $1`,
    [userId]
  );
  
  res.json({ 
    rawResults: rawFriendships,
    count: rawFriendships.length 
  });
});
```

### Step 3: Check Console Logs
The code already has debug logs:
```typescript
console.log('Friendships found:', friendships.length);
console.log('Friendships data:', JSON.stringify(friendships, null, 2));
console.log('Processed friends:', friends);
```

Check your server console for:
- Number of friendships found
- Missing user relations (null values in JSON)
- Final processed friends list

---

## Recommended Fixes

### Fix 1: Improved Query with Better Error Handling
```typescript
const friendships = await friendRepo
  .createQueryBuilder('friend')
  .leftJoinAndSelect('friend.user1', 'user1')
  .leftJoinAndSelect('friend.user2', 'user2')
  .where('friend.userId1 = :userId OR friend.userId2 = :userId', { userId })
  .orderBy('friend.createdAt', 'DESC')
  .getMany();

const friends = friendships
  .map((f: any) => {
    const friendUser = f.userId1 === userId ? f.user2 : f.user1;
    
    // Better error handling
    if (!friendUser) {
      console.warn(`Orphaned friend record found: id=${f.id}, userId1=${f.userId1}, userId2=${f.userId2}`);
      return null;
    }
    
    // Validate user data
    if (!friendUser.name || !friendUser.email) {
      console.warn(`Incomplete user data for friend: id=${friendUser.id}`);
      return null;
    }
    
    return {
      id: friendUser.id,
      name: friendUser.name,
      email: friendUser.email
    };
  })
  .filter((f: any) => f !== null);

console.log(`Successfully loaded ${friends.length} friends for user ${userId}`);
```

### Fix 2: Alternative Query Using Inner Join (Stricter)
This ensures both sides of the friendship exist:
```typescript
const friendships = await friendRepo
  .createQueryBuilder('friend')
  .innerJoinAndSelect('friend.user1', 'user1')
  .innerJoinAndSelect('friend.user2', 'user2')
  .where('friend.userId1 = :userId OR friend.userId2 = :userId', { userId })
  .orderBy('friend.createdAt', 'DESC')
  .getMany();
```
**Note**: Use `INNER JOIN` instead of `LEFT JOIN` to exclude broken relationships

### Fix 3: Add Database Constraint
Ensure referential integrity at the database level:
```sql
ALTER TABLE friend 
ADD CONSTRAINT fk_friend_user1 
FOREIGN KEY (userId1) REFERENCES user(id) ON DELETE CASCADE;

ALTER TABLE friend 
ADD CONSTRAINT fk_friend_user2 
FOREIGN KEY (userId2) REFERENCES user(id) ON DELETE CASCADE;
```

---

## Common Issues & Solutions

| Symptom | Possible Cause | Solution |
|---------|----------------|---------  |
| Friends list is empty but friends exist | Missing relations in query | Check `.leftJoinAndSelect()` calls |
| Some friends missing from list | Null/undefined user data | Add validation checks |
| Duplicate friends shown | No distinct in query | Add `.distinct(true)` to query builder |
| Performance slow with many friends | No indexes | Add database index on `userId1` and `userId2` |
| Friends disappear after user deletion | No referential integrity | Add foreign key constraints |

---

## Testing the Fix

1. **Check Server Logs**: Look for "Friendships found: X" and JSON output
2. **Verify User Data**: Ensure both users in friendship exist in DB
3. **Test Edge Cases**:
   - Delete a user and verify friends list still works
   - Add a friend and refresh chat page
   - Check if orphaned records are logged

---

## Files Involved

- [src/index.ts](src/index.ts) - Lines 651-673 (Query and mapping)
- [src/entities/Friend.ts](src/entities/Friend.ts) - Entity definition
- [src/views/chat.ejs](src/views/chat.ejs) - Display template
