const express = require('express');
const app = express();
const userModel = require('./models/user');
const postModel = require('./models/post');
const cookieParser = require('cookie-parser');
const path = require('path');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken')

app.set("view engine", "ejs");
app.use(express.json());
app.use(express.urlencoded({extended:true}));
app.use(cookieParser());


app.get('/',(req,res)=>{
    res.render("index");
});

app.post('/register', async (req,res)=>{
    try {
        let {username, name, age, email, password} = req.body;
        let user = await userModel.findOne({email});
        if(user){
            return res.status(400).send("User already exists");
        }

        bcrypt.genSalt(10, (err, salt) => {
            bcrypt.hash(password, salt, async (err, hash) => {
                if(err) return res.status(500).send("Error hashing password");
                
                let user = await userModel.create({
                    username,
                    name,
                    age,
                    email,
                    password: hash,
                });
                let token = jwt.sign({email:email, userid: user._id},"shhh");
                res.cookie("token",token);
                res.send("User registered successfully");
            });
        });
    } catch (err) {
        res.status(500).send("Error: " + err.message);
    }
});

app.listen(3000,()=>{
    console.log("you are on port 3000");
});