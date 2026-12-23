const db=require('../database'),{randomBytes}=require('crypto');
const newId=()=>randomBytes(12).toString('hex');
const row=async(sql,params=[],client=db)=>(await client.query(sql,params)).rows[0]||null;
const rows=async(sql,params=[],client=db)=>(await client.query(sql,params)).rows;
module.exports={newId,row,rows};
