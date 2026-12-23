const db=require('../database');
const {newId,row,rows}=require('./common');
const bcrypt=require('bcryptjs');
const userFields='id, id AS _id, name, puesto, email, role';
const user={
 byId:id=>row('SELECT '+userFields+' FROM users WHERE id=$1',[id]),
 byEmail:email=>row('SELECT '+userFields+' FROM users WHERE email=$1',[email]),
 authByEmail:email=>row('SELECT '+userFields+', password_hash FROM users WHERE email=$1',[email]),
 authById:id=>row('SELECT '+userFields+', password_hash FROM users WHERE id=$1',[id]),
 create:async({name,puesto,email,password,role='consulta',id=newId()})=>row('INSERT INTO users(id,name,puesto,email,password_hash,role) VALUES($1,$2,$3,$4,$5,$6) RETURNING '+userFields,[id,name,puesto,email,await bcrypt.hash(password,10),role]),
 edit:async(id,{name,puesto,email,password},expectedHash)=>row('UPDATE users SET name=$2,puesto=$3,email=$4,password_hash=COALESCE($5,password_hash) WHERE id=$1 AND password_hash=$6 RETURNING '+userFields,[id,name,puesto,email,password?await bcrypt.hash(password,10):null,expectedHash]),
 setRole:(id,role)=>row('UPDATE users SET role=$2 WHERE id=$1 RETURNING '+userFields,[id,role]),
 verify:(password,hash)=>bcrypt.compare(password,hash)
};
module.exports={user,userFields};
